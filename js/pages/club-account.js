import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { CITY_UNIVERSITIES, TURKEY_CITIES } from "../data/location-data.js";
import { CLUB_FIELDS } from "../data/club-fields.js";
import { createSearchableInput, findCanonicalOption } from "../modules/forms/searchable-input.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { applyTranslations, getCurrentLanguage, setCurrentLanguage, t } from "../modules/i18n/language.js";

const form = document.getElementById("clubAccountForm");
const editButton = document.getElementById("editClubAccount");
const cancelButton = document.getElementById("cancelClubEdit");
const saveButton = document.getElementById("saveClubAccount");
const feedback = document.getElementById("accountFeedback");
const accountIdentity = document.getElementById("accountIdentity");
const cityInput = document.getElementById("city");
const universityInput = document.getElementById("university");
const clubFieldInput = document.getElementById("clubField");
const languageToggle = document.getElementById("languageToggle");
const languageDropdown = document.getElementById("languageDropdown");
const languageCurrentLabel = document.getElementById("languageCurrentLabel");
const languageOptions = Array.from(document.querySelectorAll(".language-option"));

let citySelector;
let universitySelector;
let clubFieldSelector;
let currentUser = null;
let isEditMode = false;
let loadedCreatedAt = null;
let profileSnapshot = null;

function setupLanguageSwitcher() {
  applyTranslations(document);

  if (!languageToggle || !languageDropdown || !languageCurrentLabel) return;

  function closeLanguageDropdown() {
    languageDropdown.classList.remove("open");
    languageToggle.setAttribute("aria-expanded", "false");
  }

  function updateLanguageUI(language) {
    languageCurrentLabel.textContent = String(language || "tr").toUpperCase();
    languageOptions.forEach((option) => {
      const isActive = option.dataset.language === language;
      option.classList.toggle("active", isActive);
      option.setAttribute("aria-selected", String(isActive));
    });
  }

  languageToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = languageDropdown.classList.contains("open");
    if (isOpen) {
      closeLanguageDropdown();
      return;
    }
    languageDropdown.classList.add("open");
    languageToggle.setAttribute("aria-expanded", "true");
  });

  languageOptions.forEach((option) => {
    option.addEventListener("click", () => {
      const nextLanguage = option.dataset.language || "tr";
      if (nextLanguage === getCurrentLanguage()) {
        closeLanguageDropdown();
        return;
      }
      setCurrentLanguage(nextLanguage);
      window.location.reload();
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".language-switch")) {
      closeLanguageDropdown();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeLanguageDropdown();
  });

  updateLanguageUI(getCurrentLanguage());
}

function setFeedback(message, isError = false) {
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
  feedback.classList.toggle("success", !isError && Boolean(message));
}

function normalizePhone(phoneValue) {
  const digits = (phoneValue || "").replace(/\D/g, "");

  if (digits.length === 10 && digits.startsWith("5")) return `0${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return digits;

  return "";
}

function normalizeText(value) {
  return (value || "").trim().replace(/\s+/g, " ");
}

function fillForm(fields) {
  Object.entries(fields).forEach(([id, value]) => {
    const input = document.getElementById(id);
    if (input) input.value = value || "";
  });
}

function getSnapshotFromValues(values) {
  return {
    firstName: values.firstName || "",
    lastName: values.lastName || "",
    phone: values.phone || "",
    city: values.city || "",
    university: values.university || "",
    clubName: values.clubName || "",
    clubField: values.clubField || "",
    clubPurpose: values.clubPurpose || "",
    clubContents: values.clubContents || ""
  };
}

function restoreSnapshot() {
  if (!profileSnapshot) return;
  fillForm(profileSnapshot);
  syncFormSelections();
}

function getUniversitiesForSelectedCity() {
  const city = citySelector?.getCanonicalValue();
  if (!city) return [];
  return CITY_UNIVERSITIES[city] || [];
}

function syncUniversityState({ clearIfInvalid = true } = {}) {
  const universities = getUniversitiesForSelectedCity();
  const hasCitySelection = universities.length > 0;

  universityInput.disabled = !isEditMode || !hasCitySelection;
  universityInput.placeholder = hasCitySelection
    ? t("form.universityPlaceholderWithSearch")
    : t("form.universityPlaceholderSelectCityFirst");

  if (!hasCitySelection) {
    if (clearIfInvalid) universitySelector?.clear();
    return;
  }

  const canonicalUniversity = findCanonicalOption(universityInput.value, universities);
  if (canonicalUniversity) {
    universitySelector.setValue(canonicalUniversity, { triggerSelect: false });
  } else if (clearIfInvalid) {
    universitySelector.clear();
  }
}

function syncFormSelections() {
  const canonicalCity = citySelector.getCanonicalValue();
  if (canonicalCity) {
    citySelector.setValue(canonicalCity, { triggerSelect: false });
  }

  syncUniversityState({ clearIfInvalid: false });

  const canonicalUniversity = findCanonicalOption(universityInput.value, getUniversitiesForSelectedCity());
  if (canonicalUniversity) {
    universitySelector.setValue(canonicalUniversity, { triggerSelect: false });
  }

  const canonicalClubField = clubFieldSelector.getCanonicalValue();
  if (canonicalClubField) {
    clubFieldSelector.setValue(canonicalClubField, { triggerSelect: false });
  }
}

function setupSearchModules() {
  citySelector = createSearchableInput({
    input: cityInput,
    getOptions: () => TURKEY_CITIES,
    emptyListText: t("search.city.emptyList"),
    noResultText: t("search.city.noResult"),
    onSelect: () => {
      syncUniversityState();
      universitySelector.refresh();
    }
  });

  universitySelector = createSearchableInput({
    input: universityInput,
    getOptions: () => getUniversitiesForSelectedCity(),
    emptyListText: t("search.university.emptyListByCity"),
    noResultText: t("search.university.noResult")
  });

  clubFieldSelector = createSearchableInput({
    input: clubFieldInput,
    getOptions: () => CLUB_FIELDS,
    emptyListText: t("search.clubField.emptyList"),
    noResultText: t("search.clubField.noResult")
  });

  cityInput.addEventListener("input", () => {
    if (!isEditMode) return;

    const canonicalCity = citySelector.getCanonicalValue();
    if (!canonicalCity) {
      syncUniversityState();
      return;
    }

    syncUniversityState({ clearIfInvalid: false });
    universitySelector.refresh();
  });

  syncUniversityState();
}

function setEditMode(editable) {
  isEditMode = editable;

  form.querySelectorAll("input, textarea").forEach((input) => {
    if (input === universityInput) return;
    input.disabled = !editable;
  });

  syncUniversityState({ clearIfInvalid: false });

  editButton.hidden = editable;
  saveButton.hidden = !editable;
  cancelButton.hidden = !editable;
}

function getClubIdentity(profileData, user) {
  if (profileData?.clubName) return profileData.clubName;

  if (user?.displayName) return user.displayName;

  if (user?.email) return user.email.split("@")[0];

  return t("clubAccount.fallbackClubName");
}

function setIdentity(profileData, user) {
  const clubName = getClubIdentity(profileData, user);
  const email = user?.email || "";
  accountIdentity.textContent = `${clubName} | ${email}`;
}

async function saveClubProfile() {
  const phone = normalizePhone(form.phone.value);
  const city = citySelector.getCanonicalValue();
  const universitiesByCity = city ? CITY_UNIVERSITIES[city] || [] : [];
  const university = findCanonicalOption(form.university.value, universitiesByCity);
  const clubField = clubFieldSelector.getCanonicalValue();

  if (!phone) {
    setFeedback(t("clubAccount.feedback.invalidPhone"), true);
    return;
  }

  if (!city) {
    setFeedback(t("clubAccount.feedback.invalidCity"), true);
    return;
  }

  if (!university) {
    setFeedback(t("clubAccount.feedback.invalidUniversity"), true);
    return;
  }

  if (!clubField) {
    setFeedback(t("clubAccount.feedback.invalidField"), true);
    return;
  }

  const values = {
    firstName: normalizeText(form.firstName.value),
    lastName: normalizeText(form.lastName.value),
    phone,
    city,
    university,
    clubName: normalizeText(form.clubName.value),
    clubField,
    clubPurpose: normalizeText(form.clubPurpose.value),
    clubContents: normalizeText(form.clubContents.value)
  };

  const missing = Object.entries(values).filter(([, value]) => !value);
  if (missing.length > 0) {
    setFeedback(t("feedback.fillAllRequired"), true);
    return;
  }

  const profileRef = doc(db, "club_profiles", currentUser.uid);
  const userRef = doc(db, "users", currentUser.uid);

  const profilePayload = {
    uid: currentUser.uid,
    email: currentUser.email || "",
    role: "club",
    ...values,
    onboardingCompleted: true,
    updatedAt: serverTimestamp()
  };

  if (loadedCreatedAt) {
    profilePayload.createdAt = loadedCreatedAt;
  }

  await setDoc(profileRef, profilePayload, { merge: true });

  await setDoc(userRef, {
    role: "club",
    lastRole: "club",
    clubName: values.clubName,
    clubOnboardingCompleted: true,
    onboardingCompleted: true,
    updatedAt: serverTimestamp()
  }, { merge: true });

  profileSnapshot = getSnapshotFromValues(values);
  setIdentity(values, currentUser);
  setEditMode(false);
  setFeedback(t("clubAccount.feedback.updated"));
}

setupLanguageSwitcher();
setupSearchModules();

editButton.addEventListener("click", () => {
  setEditMode(true);
  setFeedback(t("clubAccount.feedback.editModeOn"));
});

cancelButton.addEventListener("click", () => {
  restoreSnapshot();
  setEditMode(false);
  setFeedback(t("feedback.changesCancelled"));
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isEditMode) return;

  saveButton.disabled = true;
  setFeedback("Kulup bilgileri kaydediliyor...");

  try {
    await saveClubProfile();
  } catch (error) {
    console.error("Club account save error:", error);
    setFeedback(t("feedback.saveErrorRetry"), true);
  } finally {
    saveButton.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

  currentUser = user;

  try {
    const [userSnap, studentProfileSnap, clubProfileSnap] = await Promise.all([
      getDoc(doc(db, "users", user.uid)),
      getDoc(doc(db, "student_profiles", user.uid)),
      getDoc(doc(db, "club_profiles", user.uid))
    ]);

    const userData = userSnap.exists() ? userSnap.data() : null;
    const studentProfileData = studentProfileSnap.exists() ? studentProfileSnap.data() : null;
    const clubProfileData = clubProfileSnap.exists() ? clubProfileSnap.data() : null;
    const activeRole = resolvePreferredRole(user.uid, userData) || "club";

    if (activeRole === "student") {
      setActiveRole(user.uid, "student");
      const isStudentCompleted = studentProfileData?.onboardingCompleted === true;
      window.location.href = getRouteByRoleAndStatus("student", isStudentCompleted);
      return;
    }

    setActiveRole(user.uid, "club");

    if (!clubProfileData?.onboardingCompleted) {
      window.location.href = "club-info.html";
      return;
    }

    loadedCreatedAt = clubProfileData.createdAt || null;

    const snapshot = getSnapshotFromValues(clubProfileData);
    fillForm(snapshot);
    profileSnapshot = snapshot;
    syncFormSelections();

    setIdentity(clubProfileData, user);
    setEditMode(false);
    setFeedback("");
  } catch (error) {
    console.error("Club account load error:", error);
    setFeedback(t("clubAccount.feedback.profileLoadError"), true);
  }
});
