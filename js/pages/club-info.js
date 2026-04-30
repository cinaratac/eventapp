import {
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { CITY_UNIVERSITIES, TURKEY_CITIES } from "../data/location-data.js";
import { CLUB_FIELDS } from "../data/club-fields.js";
import { createSearchableInput, findCanonicalOption } from "../modules/forms/searchable-input.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { t } from "../modules/i18n/language.js";

const form = document.getElementById("clubInfoForm");
const saveButton = document.getElementById("saveClubInfo");
const feedback = document.getElementById("clubSaveFeedback");
const signedUserEmail = document.getElementById("clubSignedUserEmail");
const cityInput = document.getElementById("city");
const universityInput = document.getElementById("university");
const clubFieldInput = document.getElementById("clubField");
const passwordInput = document.getElementById("password");
const passwordConfirmInput = document.getElementById("passwordConfirm");

let citySelector;
let universitySelector;
let clubFieldSelector;

function setFeedback(message, isError = false) {
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
  feedback.classList.toggle("success", !isError && Boolean(message));
}

function fillForm(fields) {
  Object.entries(fields).forEach(([id, value]) => {
    const input = document.getElementById(id);
    if (input && !input.value) input.value = value || "";
  });
}

function splitDisplayName(displayName) {
  if (!displayName) return { firstName: "", lastName: "" };

  const parts = displayName.trim().split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };

  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" ")
  };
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

function hasPasswordProvider(user) {
  return Array.isArray(user?.providerData)
    && user.providerData.some((provider) => provider?.providerId === "password");
}

async function ensureManualPassword(user) {
  const password = passwordInput?.value || "";
  const passwordConfirm = passwordConfirmInput?.value || "";

  if (!password || !passwordConfirm) {
    setFeedback(t("auth.feedback.passwordRequired"), true);
    return false;
  }

  if (password.length < 6) {
    setFeedback(t("auth.error.weakPassword"), true);
    return false;
  }

  if (password !== passwordConfirm) {
    setFeedback(t("auth.feedback.passwordMismatch"), true);
    return false;
  }

  if (!user?.email) {
    setFeedback(t("auth.error.invalidEmail"), true);
    return false;
  }

  try {
    if (hasPasswordProvider(user)) {
      await updatePassword(user, password);
      return true;
    }

    const credential = EmailAuthProvider.credential(user.email, password);
    await linkWithCredential(user, credential);
    return true;
  } catch (error) {
    if (error?.code === "auth/provider-already-linked") {
      try {
        await updatePassword(user, password);
        return true;
      } catch (innerError) {
        setFeedback(t("auth.error.requiresRecentLogin"), true);
        console.error("Password update after provider-linked error:", innerError);
        return false;
      }
    }

    if (error?.code === "auth/requires-recent-login") {
      setFeedback(t("auth.error.requiresRecentLogin"), true);
      return false;
    }

    if (error?.code === "auth/weak-password") {
      setFeedback(t("auth.error.weakPassword"), true);
      return false;
    }

    setFeedback(t("auth.error.unknown", { code: error?.code || "unknown" }), true);
    console.error("Manual password link error:", error);
    return false;
  }
}

function getUniversitiesForSelectedCity() {
  const city = citySelector?.getCanonicalValue();
  if (!city) return [];
  return CITY_UNIVERSITIES[city] || [];
}

function syncUniversityState({ clearIfInvalid = true } = {}) {
  const universities = getUniversitiesForSelectedCity();
  const hasCitySelection = universities.length > 0;

  universityInput.disabled = !hasCitySelection;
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

async function ensureClubRoleContext(user) {
  const userSnap = await getDoc(doc(db, "users", user.uid));
  const userData = userSnap.exists() ? userSnap.data() : null;
  const activeRole = resolvePreferredRole(user.uid, userData) || "club";

  if (activeRole === "club") {
    setActiveRole(user.uid, "club");
    return true;
  }

  const studentProfileSnap = await getDoc(doc(db, "student_profiles", user.uid));
  const isStudentCompleted = studentProfileSnap.exists() && studentProfileSnap.data().onboardingCompleted === true;

  window.location.href = getRouteByRoleAndStatus("student", isStudentCompleted);
  return false;
}

async function getClubProfile(user) {
  const profileRef = doc(db, "club_profiles", user.uid);
  const snap = await getDoc(profileRef);

  if (!snap.exists()) {
    return { exists: false, onboardingCompleted: false };
  }

  const data = snap.data();
  return {
    exists: true,
    onboardingCompleted: data.onboardingCompleted === true,
    data
  };
}

async function loadExistingClubProfile(user) {
  const profile = await getClubProfile(user);

  if (!profile.exists) {
    const name = splitDisplayName(user.displayName || "");
    fillForm({
      firstName: name.firstName,
      lastName: name.lastName
    });

    syncFormSelections();
    return;
  }

  const data = profile.data;

  fillForm({
    firstName: data.firstName,
    lastName: data.lastName,
    phone: data.phone,
    city: data.city,
    university: data.university,
    clubName: data.clubName,
    clubField: data.clubField,
    clubPurpose: data.clubPurpose,
    clubContents: data.clubContents
  });

  syncFormSelections();
}

async function saveClubProfile(user) {
  const phone = normalizePhone(form.phone.value);
  const city = citySelector.getCanonicalValue();
  const universitiesByCity = city ? CITY_UNIVERSITIES[city] || [] : [];
  const university = findCanonicalOption(form.university.value, universitiesByCity);
  const clubField = clubFieldSelector.getCanonicalValue();

  if (!phone) {
    setFeedback(t("clubInfo.feedback.invalidPhone"), true);
    return;
  }

  if (!city) {
    setFeedback(t("clubInfo.feedback.invalidCity"), true);
    return;
  }

  if (!university) {
    setFeedback(t("clubInfo.feedback.invalidUniversity"), true);
    return;
  }

  if (!clubField) {
    setFeedback(t("clubInfo.feedback.invalidField"), true);
    return;
  }

  const passwordReady = await ensureManualPassword(user);
  if (!passwordReady) return;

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

  const missing = Object.entries(values)
    .filter(([, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    setFeedback(t("feedback.fillAllRequired"), true);
    return;
  }

  const profileRef = doc(db, "club_profiles", user.uid);
  const userRef = doc(db, "users", user.uid);

  const [existingProfile, existingUser] = await Promise.all([
    getDoc(profileRef),
    getDoc(userRef)
  ]);

  const existingUserData = existingUser.exists() ? existingUser.data() : {};
  const existingRoles = existingUserData?.roles && typeof existingUserData.roles === "object"
    ? existingUserData.roles
    : {};

  await setDoc(profileRef, {
    uid: user.uid,
    email: user.email || "",
    role: "club",
    ...values,
    onboardingCompleted: true,
    updatedAt: serverTimestamp(),
    createdAt: existingProfile.exists() ? existingProfile.data().createdAt || serverTimestamp() : serverTimestamp()
  }, { merge: true });

  await setDoc(userRef, {
    role: "club",
    lastRole: "club",
    clubName: values.clubName,
    roles: {
      ...existingRoles,
      club: true
    },
    clubOnboardingCompleted: true,
    onboardingCompleted: true,
    profileCompletedAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  }, { merge: true });

  setActiveRole(user.uid, "club");
  setFeedback(t("clubInfo.feedback.savedRedirect"));

  setTimeout(() => {
    window.location.href = "club-dashboard.html";
  }, 700);
}

setupSearchModules();

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

  try {
    const canStayOnClubFlow = await ensureClubRoleContext(user);
    if (!canStayOnClubFlow) return;

    signedUserEmail.textContent = user.email || "";

    const profile = await getClubProfile(user);
    if (profile.onboardingCompleted) {
      window.location.href = "club-dashboard.html";
      return;
    }

    await loadExistingClubProfile(user);
  } catch (error) {
    console.error("Club profile load error:", error);
    setFeedback(t("clubInfo.feedback.profileLoadError"), true);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    setFeedback(t("clubInfo.feedback.saving"));

    try {
      await saveClubProfile(user);
    } catch (error) {
      console.error("Club profile save error:", error);
      setFeedback(t("feedback.saveErrorRetry"), true);
    } finally {
      saveButton.disabled = false;
    }
  });
});
