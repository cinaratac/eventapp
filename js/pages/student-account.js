import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { CITY_UNIVERSITIES, TURKEY_CITIES } from "../data/location-data.js";
import { createSearchableInput, findCanonicalOption } from "../modules/forms/searchable-input.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { applyTranslations, getCurrentLanguage, setCurrentLanguage, t } from "../modules/i18n/language.js";

const form = document.getElementById("studentAccountForm");
const editButton = document.getElementById("editStudentAccount");
const cancelButton = document.getElementById("cancelStudentEdit");
const saveButton = document.getElementById("saveStudentAccount");
const feedback = document.getElementById("accountFeedback");
const accountIdentity = document.getElementById("accountIdentity");
const cityInput = document.getElementById("city");
const universityInput = document.getElementById("university");
const languageToggle = document.getElementById("languageToggle");
const languageDropdown = document.getElementById("languageDropdown");
const languageCurrentLabel = document.getElementById("languageCurrentLabel");
const languageOptions = Array.from(document.querySelectorAll(".language-option"));

let citySelector;
let universitySelector;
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
    district: values.district || "",
    department: values.department || "",
    classYear: values.classYear || ""
  };
}

function restoreSnapshot() {
  if (!profileSnapshot) return;
  fillForm(profileSnapshot);
  syncLocationValuesFromForm();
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

function syncLocationValuesFromForm() {
  const canonicalCity = citySelector.getCanonicalValue();
  if (canonicalCity) {
    citySelector.setValue(canonicalCity, { triggerSelect: false });
  }

  syncUniversityState({ clearIfInvalid: false });

  const canonicalUniversity = findCanonicalOption(universityInput.value, getUniversitiesForSelectedCity());
  if (canonicalUniversity) {
    universitySelector.setValue(canonicalUniversity, { triggerSelect: false });
  }
}

function setupLocationSelectors() {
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

  form.querySelectorAll("input").forEach((input) => {
    if (input === universityInput) return;
    input.disabled = !editable;
  });

  syncUniversityState({ clearIfInvalid: false });

  editButton.hidden = editable;
  saveButton.hidden = !editable;
  cancelButton.hidden = !editable;
}

function getFirstName(profileData, user) {
  if (profileData?.firstName) return profileData.firstName;

  if (user?.displayName) return user.displayName.split(" ")[0];

  if (user?.email) return user.email.split("@")[0];

  return t("studentAccount.userFallback");
}

function setIdentity(profileData, user) {
  const firstName = getFirstName(profileData, user);
  const email = user?.email || "";
  accountIdentity.textContent = `${firstName} | ${email}`;
}

async function saveStudentProfile() {
  const phone = normalizePhone(form.phone.value);
  const city = citySelector.getCanonicalValue();
  const universitiesByCity = city ? CITY_UNIVERSITIES[city] || [] : [];
  const university = findCanonicalOption(form.university.value, universitiesByCity);

  if (!phone) {
    setFeedback(t("studentAccount.feedback.invalidPhone"), true);
    return;
  }

  if (!city) {
    setFeedback(t("studentAccount.feedback.invalidCity"), true);
    return;
  }

  if (!university) {
    setFeedback(t("studentAccount.feedback.invalidUniversity"), true);
    return;
  }

  const values = {
    firstName: normalizeText(form.firstName.value),
    lastName: normalizeText(form.lastName.value),
    phone,
    city,
    university,
    district: normalizeText(form.district.value),
    department: normalizeText(form.department.value),
    classYear: normalizeText(form.classYear.value)
  };

  const missing = Object.entries(values).filter(([, value]) => !value);
  if (missing.length > 0) {
    setFeedback(t("feedback.fillAllRequired"), true);
    return;
  }

  const profileRef = doc(db, "student_profiles", currentUser.uid);
  const userRef = doc(db, "users", currentUser.uid);
  const fullName = `${values.firstName} ${values.lastName}`.trim();

  const profilePayload = {
    uid: currentUser.uid,
    email: currentUser.email || "",
    role: "student",
    ...values,
    onboardingCompleted: true,
    updatedAt: serverTimestamp()
  };

  if (loadedCreatedAt) {
    profilePayload.createdAt = loadedCreatedAt;
  }

  await setDoc(profileRef, profilePayload, { merge: true });

  await setDoc(userRef, {
    role: "student",
    lastRole: "student",
    displayName: fullName,
    studentOnboardingCompleted: true,
    onboardingCompleted: true,
    updatedAt: serverTimestamp()
  }, { merge: true });

  profileSnapshot = getSnapshotFromValues(values);
  setIdentity(values, currentUser);
  setEditMode(false);
  setFeedback(t("studentAccount.feedback.updated"));
}

setupLanguageSwitcher();
setupLocationSelectors();

editButton.addEventListener("click", () => {
  setEditMode(true);
  setFeedback(t("studentAccount.feedback.editModeOn"));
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
  setFeedback("Bilgiler kaydediliyor...");

  try {
    await saveStudentProfile();
  } catch (error) {
    console.error("Student account save error:", error);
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
    const activeRole = resolvePreferredRole(user.uid, userData) || "student";

    if (activeRole === "club") {
      setActiveRole(user.uid, "club");
      const isClubCompleted = clubProfileData?.onboardingCompleted === true;
      window.location.href = getRouteByRoleAndStatus("club", isClubCompleted);
      return;
    }

    setActiveRole(user.uid, "student");

    if (!studentProfileData?.onboardingCompleted) {
      window.location.href = "info.html";
      return;
    }

    loadedCreatedAt = studentProfileData.createdAt || null;

    const snapshot = getSnapshotFromValues(studentProfileData);
    fillForm(snapshot);
    profileSnapshot = snapshot;
    syncLocationValuesFromForm();

    setIdentity(studentProfileData, user);
    setEditMode(false);
    setFeedback("");
  } catch (error) {
    console.error("Student account load error:", error);
    setFeedback(t("studentAccount.feedback.profileLoadError"), true);
  }
});
