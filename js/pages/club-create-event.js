import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { CITY_UNIVERSITIES } from "../data/location-data.js";
import { COMMON_DEPARTMENTS } from "../data/department-data.js";
import { createSearchableInput, findCanonicalOption } from "../modules/forms/searchable-input.js";
import { parseDeadlineFromInput } from "../modules/events/event-utils.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { t } from "../modules/i18n/language.js";

const form = document.getElementById("createEventForm");
const saveButton = document.getElementById("saveEventButton");
const feedback = document.getElementById("eventFeedback");
const identityLine = document.getElementById("clubIdentity");
const feeTypeSelect = document.getElementById("eventFeeType");
const feeAmountInput = document.getElementById("eventFeeAmount");
const targetScopeSelect = document.getElementById("targetScope");
const targetUniversityInput = document.getElementById("targetUniversity");
const targetDepartmentInput = document.getElementById("targetDepartment");
const targetUniversityWrap = document.getElementById("targetUniversityWrap");
const targetDepartmentWrap = document.getElementById("targetDepartmentWrap");
const imageFileInput = document.getElementById("eventImageFile");
const imageUrlInput = document.getElementById("eventImageUrl");
const imagePreview = document.getElementById("eventImagePreview");

const allUniversities = [...new Set(
  Object.values(CITY_UNIVERSITIES)
    .flat()
    .filter(Boolean)
)].sort((a, b) => a.localeCompare(b, "tr"));

const NATURE_IMAGE_POOL = Object.freeze([
  "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1470770903676-69b98201ea1c?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1426604966848-d7adac402bff?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1418065460487-3e41a6c84dc5?auto=format&fit=crop&w=1600&q=80",
  "https://images.unsplash.com/photo-1431794062232-2a99a5431c6c?auto=format&fit=crop&w=1600&q=80"
]);

let currentUser = null;
let clubProfile = null;
let universitySelector = null;
let departmentSelector = null;
let previewObjectUrl = null;
let autoNatureImageUrl = "";

function setFeedback(message, isError = false) {
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
  feedback.classList.toggle("success", !isError && Boolean(message));
}

function normalizeText(value) {
  return (value || "").trim().replace(/\s+/g, " ");
}

function getRandomNatureImageUrl() {
  const index = Math.floor(Math.random() * NATURE_IMAGE_POOL.length);
  return NATURE_IMAGE_POOL[index];
}

function cleanupPreviewObjectUrl() {
  if (!previewObjectUrl) return;
  URL.revokeObjectURL(previewObjectUrl);
  previewObjectUrl = null;
}

function updateImagePreview() {
  const file = imageFileInput.files?.[0] || null;
  const imageUrl = normalizeText(imageUrlInput.value);

  if (file) {
    cleanupPreviewObjectUrl();
    previewObjectUrl = URL.createObjectURL(file);
    imagePreview.src = previewObjectUrl;
    imagePreview.hidden = false;
    return;
  }

  cleanupPreviewObjectUrl();

  if (imageUrl) {
    imagePreview.src = imageUrl;
    imagePreview.hidden = false;
    return;
  }

  autoNatureImageUrl = "";
  imagePreview.hidden = true;
  imagePreview.removeAttribute("src");
}

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(t("clubCreateEvent.feedback.imageReadError")));
    reader.readAsDataURL(file);
  });
}

function setupUniversitySelector() {
  universitySelector = createSearchableInput({
    input: targetUniversityInput,
    getOptions: () => allUniversities,
    emptyListText: t("search.university.emptyList"),
    noResultText: t("search.university.noResult"),
    clearIfNoCanonicalMatch: true,
    restoreLastSelectedOnInvalid: true
  });
}

function setupDepartmentSelector() {
  departmentSelector = createSearchableInput({
    input: targetDepartmentInput,
    getOptions: () => COMMON_DEPARTMENTS,
    emptyListText: t("search.department.emptyList"),
    noResultText: t("search.department.noResult"),
    clearIfNoCanonicalMatch: true,
    restoreLastSelectedOnInvalid: true
  });
}

function syncFeeUI() {
  const isPaid = feeTypeSelect.value === "paid";
  feeAmountInput.hidden = !isPaid;
  feeAmountInput.disabled = !isPaid;
  feeAmountInput.required = isPaid;

  if (!isPaid) {
    feeAmountInput.value = "";
  }
}

function syncScopeUI() {
  const scope = targetScopeSelect.value;
  const requiresUniversity = scope === "university" || scope === "department";
  const requiresDepartment = scope === "department";

  targetUniversityWrap.hidden = !requiresUniversity;
  targetDepartmentWrap.hidden = !requiresDepartment;

  targetUniversityInput.disabled = !requiresUniversity;
  targetDepartmentInput.disabled = !requiresDepartment;

  targetUniversityInput.required = requiresUniversity;
  targetDepartmentInput.required = requiresDepartment;

  if (requiresUniversity && !targetUniversityInput.value && clubProfile?.university) {
    universitySelector?.setValue(clubProfile.university, { triggerSelect: false });
  }
}

async function loadContext(user) {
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
    return false;
  }

  setActiveRole(user.uid, "club");

  const isClubCompleted = clubProfileData?.onboardingCompleted === true;
  if (!isClubCompleted) {
    window.location.href = "club-info.html";
    return false;
  }

  // Firestore kurallarindaki isClubUser kontrolu users dokumanina bakiyor.
  // Kulup rolune geciste users kaydini club olarak senkron tutuyoruz.
  await setDoc(doc(db, "users", user.uid), {
    role: "club",
    lastRole: "club",
    updatedAt: serverTimestamp()
  }, { merge: true });

  clubProfile = clubProfileData;
  const clubName = clubProfileData?.clubName || t("dashboard.clubFallback");
  identityLine.textContent = `${clubName} | ${user.email || ""}`;

  const preferredUniversity = findCanonicalOption(clubProfileData?.university || "", allUniversities);
  if (preferredUniversity) {
    universitySelector?.setValue(preferredUniversity, { triggerSelect: false });
  }

  return true;
}

async function saveEvent() {
  const title = normalizeText(form.eventTitle.value);
  const description = normalizeText(form.eventDescription.value);
  const purpose = normalizeText(form.eventPurpose.value);
  const feeType = feeTypeSelect.value;
  const feeAmountRaw = Number(feeAmountInput.value);
  const targetScope = form.targetScope.value;
  const targetSector = normalizeText(form.targetSector.value);
  const quota = Number(form.eventQuota.value);
  const deadlineAtMs = parseDeadlineFromInput(form.eventDeadline.value);
  const selectedFile = imageFileInput.files?.[0] || null;
  let imageUrl = normalizeText(form.eventImageUrl.value);

  if (!title || !description || !purpose || !targetSector) {
    setFeedback(t("feedback.fillAllRequired"), true);
    return;
  }

  let feeAmount = 0;
  let feeInfo = "Ucretsiz";

  if (feeType === "paid") {
    if (!Number.isFinite(feeAmountRaw) || feeAmountRaw < 1) {
      setFeedback(t("clubCreateEvent.feedback.invalidFee"), true);
      return;
    }

    feeAmount = Math.floor(feeAmountRaw);
    feeInfo = `${feeAmount} TL`;
  }

  if (selectedFile) {
    if (selectedFile.size > 450 * 1024) {
      setFeedback(t("clubCreateEvent.feedback.imageTooLarge"), true);
      return;
    }

    imageUrl = await readImageAsDataUrl(selectedFile);
  }

  if (!imageUrl) {
    if (!autoNatureImageUrl) {
      autoNatureImageUrl = getRandomNatureImageUrl();
    }
    imageUrl = autoNatureImageUrl;
  }

  if (!Number.isFinite(quota) || quota < 1) {
    setFeedback(t("clubCreateEvent.feedback.invalidQuota"), true);
    return;
  }

  if (!deadlineAtMs || deadlineAtMs < Date.now()) {
    setFeedback(t("clubCreateEvent.feedback.invalidDeadline"), true);
    return;
  }

  let targetUniversity = "";
  let targetDepartment = "";

  if (targetScope === "university" || targetScope === "department") {
    targetUniversity = findCanonicalOption(form.targetUniversity.value, allUniversities);
    if (!targetUniversity) {
      setFeedback(t("clubCreateEvent.feedback.invalidTargetUniversity"), true);
      return;
    }
  }

  if (targetScope === "department") {
    targetDepartment = findCanonicalOption(form.targetDepartment.value, COMMON_DEPARTMENTS);
    if (!targetDepartment) {
      setFeedback(t("clubCreateEvent.feedback.invalidTargetDepartment"), true);
      return;
    }
  }

  const payload = {
    clubId: currentUser.uid,
    clubName: clubProfile?.clubName || t("dashboard.clubFallback"),
    clubUniversity: clubProfile?.university || "",
    clubField: clubProfile?.clubField || "",
    title,
    description,
    purpose,
    feeType,
    feeAmount,
    feeInfo,
    targetScope,
    targetUniversity,
    targetDepartment,
    targetSector,
    imageUrl,
    quota,
    deadlineAtMs,
    registrationClosed: false,
    hiddenFromClubList: false,
    hiddenGlobally: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdAtMs: Date.now()
  };

  await addDoc(collection(db, "events"), payload);

  setFeedback(t("clubCreateEvent.feedback.createdRedirect"));
  setTimeout(() => {
    window.location.href = "club-events.html";
  }, 700);
}

setupUniversitySelector();
setupDepartmentSelector();
syncFeeUI();
syncScopeUI();
updateImagePreview();

feeTypeSelect.addEventListener("change", syncFeeUI);
targetScopeSelect.addEventListener("change", syncScopeUI);
imageFileInput.addEventListener("change", updateImagePreview);
imageUrlInput.addEventListener("input", updateImagePreview);

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

  currentUser = user;

  try {
    const canContinue = await loadContext(user);
    if (!canContinue) return;
  } catch (error) {
    console.error("Create event context error:", error);
    setFeedback(t("clubCreateEvent.feedback.contextLoadError"), true);
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    saveButton.disabled = true;
    setFeedback(t("clubCreateEvent.feedback.creating"));

    try {
      await saveEvent();
    } catch (error) {
      console.error("Create event save error:", error);
      const code = String(error?.code || "");
      if (code === "permission-denied") {
        setFeedback(t("clubCreateEvent.feedback.permissionDenied"), true);
      } else {
        setFeedback(t("clubCreateEvent.feedback.createFailedCode", { code: code || "unknown" }), true);
      }
    } finally {
      saveButton.disabled = false;
    }
  });
});
