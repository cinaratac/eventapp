import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, deleteDoc, doc, getDoc, getDocFromServer, getDocs, query, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { canStudentSeeEvent, formatDeadline, getStudentEventPriority, isPastEvent, isRegistrationClosed } from "../modules/events/event-utils.js";
import { clearActiveRole, getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { applyTranslations, getCurrentLanguage, onLanguageChange, setCurrentLanguage, t } from "../modules/i18n/language.js";

const profileToggle = document.getElementById("profileToggle");
const profileDrawer = document.getElementById("profileDrawer");
const drawerBackdrop = document.getElementById("drawerBackdrop");
const logoutButton = document.getElementById("logoutButton");
const welcomeTextEl = document.getElementById("welcomeText");
const eventsGrid = document.getElementById("eventsGrid");
const eventModalBackdrop = document.getElementById("eventModalBackdrop");
const eventModal = document.getElementById("eventModal");
const closeEventModalBtn = document.getElementById("closeEventModal");
const modalEventImage = document.getElementById("modalEventImage");
const modalEventTitle = document.getElementById("modalEventTitle");
const modalEventMeta = document.getElementById("modalEventMeta");
const modalEventDesc = document.getElementById("modalEventDesc");
const modalEventPurpose = document.getElementById("modalEventPurpose");
const registerEventBtn = document.getElementById("registerEventBtn");
const unregisterEventBtn = document.getElementById("unregisterEventBtn");
const languageToggle = document.getElementById("languageToggle");
const languageDropdown = document.getElementById("languageDropdown");
const languageCurrentLabel = document.getElementById("languageCurrentLabel");
const languageOptions = Array.from(document.querySelectorAll(".language-option"));

let selectedEvent = null;
let currentUser = null;
let currentStudentProfile = null;
let registeredEventIds = new Set();
let registerInFlight = false;
let registrationActionType = null;
let lastRegisterDebug = null;
let currentWelcomeName = "";

function renderEmptyState() {
  eventsGrid.innerHTML = "";
  const empty = document.createElement("article");
  empty.className = "event-card";
  empty.innerHTML = `
    <h3>${t("dashboard.empty.title")}</h3>
    <p class="event-desc">${t("dashboard.empty.desc")}</p>
  `;
  eventsGrid.appendChild(empty);
}

function getPriorityLabel(priority) {
  if (priority === 0) return t("dashboard.priority.departmentUniversity");
  if (priority === 1) return t("dashboard.priority.university");
  if (priority === 2) return t("dashboard.priority.departmentRelated");
  return t("dashboard.priority.general");
}

function getScopeLabel(event) {
  if (event.targetScope === "department") return t("dashboard.scope.department");
  if (event.targetScope === "university") return t("dashboard.scope.university");
  return t("dashboard.scope.all");
}

function getStudentDisplayName() {
  const firstName = (currentStudentProfile?.firstName || "").trim();
  const lastName = (currentStudentProfile?.lastName || "").trim();
  const fullName = `${firstName} ${lastName}`.trim();

  if (fullName) return fullName;
  if (currentUser?.displayName) return currentUser.displayName;
  if (currentUser?.email) return currentUser.email.split("@")[0];

  return t("dashboard.studentFallback");
}

function getRegisterErrorMessage(error) {
  const code = String(error?.code || "").trim();

  if (code === "permission-denied") {
    return t("dashboard.errors.register.permissionDenied");
  }

  if (code === "failed-precondition") {
    return t("dashboard.errors.register.failedPrecondition");
  }

  if (code === "unavailable") {
    return t("dashboard.errors.register.unavailable");
  }

  if (code === "not-found") {
    return t("dashboard.errors.register.notFound");
  }

  if (code) {
    return t("dashboard.errors.register.genericCode", { code });
  }

  return t("dashboard.errors.register.generic");
}

function getUnregisterErrorMessage(error) {
  const code = String(error?.code || "").trim();

  if (code === "permission-denied") {
    return t("dashboard.errors.unregister.permissionDenied");
  }

  if (code === "unavailable") {
    return t("dashboard.errors.unregister.unavailable");
  }

  if (code) {
    return t("dashboard.errors.unregister.genericCode", { code });
  }

  return t("dashboard.errors.unregister.generic");
}

function getEventStatusLabel(event) {
  if (isRegistrationClosed(event)) return t("dashboard.status.expired");
  if (registeredEventIds.has(event.id)) return t("dashboard.status.registered");
  return t("dashboard.status.open");
}

function getRegisterButtonState(event) {
  if (!event) {
    return { label: t("dashboard.actions.register"), disabled: true, style: "open" };
  }

  if (registeredEventIds.has(event.id)) {
    return { label: t("dashboard.actions.registered"), disabled: true, style: "registered" };
  }

  if (isRegistrationClosed(event)) {
    return { label: t("dashboard.status.expired"), disabled: true, style: "expired" };
  }

  return { label: t("dashboard.actions.register"), disabled: false, style: "open" };
}

function applyRegisterButtonState(event) {
  if (!registerEventBtn) return;

  const state = getRegisterButtonState(event);
  registerEventBtn.textContent = registerInFlight && registrationActionType === "register"
    ? t("dashboard.actions.registering")
    : state.label;
  registerEventBtn.disabled = state.disabled || registerInFlight;

  registerEventBtn.classList.remove("is-open", "is-registered", "is-expired");
  registerEventBtn.classList.add(`is-${state.style}`);
}

function getUnregisterButtonState(event) {
  if (!event || !registeredEventIds.has(event.id)) {
    return { visible: false, disabled: true, label: t("dashboard.actions.unregister") };
  }

  return { visible: true, disabled: registerInFlight, label: t("dashboard.actions.unregister") };
}

function applyUnregisterButtonState(event) {
  if (!unregisterEventBtn) return;

  const state = getUnregisterButtonState(event);
  unregisterEventBtn.hidden = !state.visible;
  unregisterEventBtn.disabled = state.disabled;
  unregisterEventBtn.textContent = registerInFlight && registrationActionType === "unregister"
    ? t("dashboard.actions.unregistering")
    : state.label;
}

function applyModalActionButtonsState(event) {
  applyRegisterButtonState(event);
  applyUnregisterButtonState(event);
}

function getVisibilityRankForSort(event, studentProfile) {
  const priority = getStudentEventPriority(event, studentProfile);
  const past = isPastEvent(event);
  const deadlineMs = Number(event.deadlineAtMs || 0);

  return {
    priority,
    pastRank: past ? 1 : 0,
    deadlineRank: past ? -deadlineMs : deadlineMs
  };
}

function renderEvents(events, studentProfile) {
  if (!eventsGrid) return;

  eventsGrid.innerHTML = "";

  const scored = events
    .map((event) => {
      const ranking = getVisibilityRankForSort(event, studentProfile);
      return { event, ...ranking };
    })
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.pastRank !== b.pastRank) return a.pastRank - b.pastRank;
      return a.deadlineRank - b.deadlineRank;
    });

  if (scored.length === 0) {
    renderEmptyState();
    return;
  }

  scored.forEach(({ event, priority }) => {
    const card = document.createElement("article");
    card.className = "event-card";

    const deadlineLabel = formatDeadline(event.deadlineAtMs);
    const eventImageUrl = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";
    const statusLabel = getEventStatusLabel(event);
    const clubName = event.clubName || t("dashboard.clubFallback");

    card.innerHTML = `
      <img class="event-image" src="${eventImageUrl}" alt="${event.title}">
      <span class="event-date">${deadlineLabel}</span>
      <h3>${event.title}</h3>
      <p class="event-meta">${clubName} | ${getScopeLabel(event)}</p>
      <p class="event-meta">${statusLabel} | ${getPriorityLabel(priority)}</p>
    `;

    card.addEventListener("click", () => {
      openEventModal(event, priority);
    });

    eventsGrid.appendChild(card);
  });
}

function openEventModal(event, priority) {
  selectedEvent = event;

  const deadlineLabel = formatDeadline(event.deadlineAtMs);
  const statusLabel = getEventStatusLabel(event);
  const clubName = event.clubName || t("dashboard.clubFallback");
  const title = event.title || t("dashboard.eventFallback");
  const description = event.description || t("dashboard.modal.noDescription");
  const purpose = event.purpose || "-";
  modalEventImage.src = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";
  modalEventTitle.textContent = title;
  modalEventMeta.textContent = t("dashboard.modal.meta", {
    clubName,
    scope: getScopeLabel(event),
    status: statusLabel,
    deadline: deadlineLabel,
    priority: getPriorityLabel(priority)
  });
  modalEventDesc.textContent = description;
  modalEventPurpose.textContent = t("dashboard.modal.purpose", { purpose });
  applyModalActionButtonsState(event);

  eventModalBackdrop.hidden = false;
  eventModal.classList.add("open");
  eventModal.setAttribute("aria-hidden", "false");
}

function closeEventModal() {
  selectedEvent = null;
  registerInFlight = false;
  registrationActionType = null;
  eventModal.classList.remove("open");
  eventModal.setAttribute("aria-hidden", "true");
  eventModalBackdrop.hidden = true;
}

function openDrawer() {
  profileDrawer.classList.add("open");
  profileDrawer.setAttribute("aria-hidden", "false");
  drawerBackdrop.classList.add("open");
  profileToggle.setAttribute("aria-expanded", "true");
}

function closeDrawer() {
  profileDrawer.classList.remove("open");
  profileDrawer.setAttribute("aria-hidden", "true");
  drawerBackdrop.classList.remove("open");
  profileToggle.setAttribute("aria-expanded", "false");
}

function setupDrawer() {
  if (!profileToggle || !profileDrawer || !drawerBackdrop) return;

  profileToggle.addEventListener("click", (event) => {
    event.stopPropagation();

    const isOpen = profileDrawer.classList.contains("open");
    if (isOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  drawerBackdrop.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && profileDrawer.classList.contains("open")) {
      closeDrawer();
    }
  });
}

function updateWelcomeText() {
  if (!welcomeTextEl) return;
  const name = currentWelcomeName || t("dashboard.userFallback");
  welcomeTextEl.textContent = t("dashboard.welcome", { name });
}

function refreshLocalizedDashboardContent() {
  updateWelcomeText();

  if (selectedEvent && eventModal.classList.contains("open")) {
    const priority = getStudentEventPriority(selectedEvent, currentStudentProfile || {});
    openEventModal(selectedEvent, priority);
  } else if (selectedEvent) {
    applyModalActionButtonsState(selectedEvent);
  }

  if (currentStudentProfile) {
    loadStudentVisibleEvents(currentStudentProfile || {}).catch((error) => {
      console.error("Dashboard localization refresh error:", error);
    });
  }
}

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
      setCurrentLanguage(nextLanguage);
      closeLanguageDropdown();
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
  updateWelcomeText();

  onLanguageChange((language) => {
    updateLanguageUI(language);
    refreshLocalizedDashboardContent();
  });
}

function getFirstName(userData, profileData, fallbackEmail) {
  if (profileData?.firstName) return profileData.firstName;

  if (userData?.displayName) return userData.displayName.split(" ")[0];

  if (fallbackEmail) {
    return fallbackEmail.split("@")[0];
  }

  return t("dashboard.userFallback");
}

async function loadStudentVisibleEvents(studentProfileData) {
  const eventsSnap = await getDocs(collection(db, "events"));
  const events = eventsSnap.docs.map((eventDoc) => ({
    id: eventDoc.id,
    ...eventDoc.data()
  }));

  const visibleEvents = events.filter((event) => (
    canStudentSeeEvent(event, studentProfileData)
    && !isPastEvent(event)
  ));
  renderEvents(visibleEvents, studentProfileData);
}

async function loadStudentRegistrations(studentId) {
  const registrationsQuery = query(
    collection(db, "event_registrations"),
    where("studentId", "==", studentId)
  );

  const registrationsSnap = await getDocs(registrationsQuery);
  registeredEventIds = new Set(
    registrationsSnap.docs
      .map((registrationDoc) => registrationDoc.data()?.eventId || "")
      .filter(Boolean)
  );
}

async function registerToSelectedEvent() {
  if (!selectedEvent || !currentUser) return;

  registrationActionType = "register";
  registerInFlight = true;
  applyModalActionButtonsState(selectedEvent);

  try {
    const latestEventRef = doc(db, "events", selectedEvent.id);
    const latestEventSnap = await getDocFromServer(latestEventRef);

    if (!latestEventSnap.exists()) {
      window.alert(t("dashboard.alerts.eventNotFound"));
      closeEventModal();
      return;
    }

    const latestEvent = { id: latestEventSnap.id, ...latestEventSnap.data() };
    selectedEvent = latestEvent;

    if (latestEvent.hiddenGlobally === true) {
      window.alert(t("dashboard.alerts.eventHidden"));
      return;
    }

    if (!latestEvent.clubId) {
      window.alert(t("dashboard.alerts.missingClubId"));
      return;
    }

    if (registeredEventIds.has(latestEvent.id)) {
      applyModalActionButtonsState(latestEvent);
      return;
    }

    if (isRegistrationClosed(latestEvent)) {
      await loadStudentVisibleEvents(currentStudentProfile || {});
      applyModalActionButtonsState(latestEvent);
      window.alert(t("dashboard.alerts.registrationClosed"));
      return;
    }

    const registrationDocId = `${latestEvent.id}_${currentUser.uid}`;
    const registrationRef = doc(db, "event_registrations", registrationDocId);
    const payload = {
      registrationId: registrationRef.id,
      eventId: latestEvent.id,
      eventTitle: latestEvent.title || t("dashboard.eventFallback"),
      eventImageUrl: latestEvent.imageUrl || "",
      deadlineAtMs: Number(latestEvent.deadlineAtMs || 0),
      clubId: latestEvent.clubId || "",
      clubName: latestEvent.clubName || t("dashboard.clubFallback"),
      studentId: currentUser.uid,
      studentEmail: currentUser.email || "",
      studentFirstName: currentStudentProfile?.firstName || "",
      studentLastName: currentStudentProfile?.lastName || "",
      studentName: getStudentDisplayName(),
      studentPhone: currentStudentProfile?.phone || "",
      studentUniversity: currentStudentProfile?.university || "",
      studentDepartment: currentStudentProfile?.department || "",
      studentClassYear: currentStudentProfile?.classYear || "",
      studentCity: currentStudentProfile?.city || "",
      studentDistrict: currentStudentProfile?.district || "",
      registeredAtMs: Date.now(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    lastRegisterDebug = {
      authUid: currentUser.uid,
      docId: registrationRef.id,
      eventId: payload.eventId,
      studentId: payload.studentId,
      hiddenGlobally: latestEvent.hiddenGlobally === true,
      registrationClosed: latestEvent.registrationClosed === true,
      deadlineAtMs: Number(latestEvent.deadlineAtMs || 0)
    };

    await setDoc(registrationRef, payload, { merge: true });

    registeredEventIds.add(latestEvent.id);
    await loadStudentVisibleEvents(currentStudentProfile || {});
    applyModalActionButtonsState(latestEvent);

    window.alert(t("dashboard.alerts.registerSuccess"));
  } catch (error) {
    console.error("Register event error:", error);
    if (String(error?.code || "") === "permission-denied" && lastRegisterDebug) {
      const info = [
        "Rule Debug:",
        `authUid=${lastRegisterDebug.authUid}`,
        `docId=${lastRegisterDebug.docId}`,
        `eventId=${lastRegisterDebug.eventId}`,
        `studentId=${lastRegisterDebug.studentId}`,
        `hiddenGlobally=${lastRegisterDebug.hiddenGlobally}`,
        `registrationClosed=${lastRegisterDebug.registrationClosed}`
      ].join("\n");
      console.error(info);
      window.alert(`${getRegisterErrorMessage(error)}\n\n${info}`);
      return;
    }
    window.alert(getRegisterErrorMessage(error));
  } finally {
    registerInFlight = false;
    registrationActionType = null;
    applyModalActionButtonsState(selectedEvent);
  }
}

async function unregisterFromSelectedEvent() {
  if (!selectedEvent || !currentUser) return;

  if (!registeredEventIds.has(selectedEvent.id)) {
    applyModalActionButtonsState(selectedEvent);
    return;
  }

  registrationActionType = "unregister";
  registerInFlight = true;
  applyModalActionButtonsState(selectedEvent);

  try {
    const registrationDocId = `${selectedEvent.id}_${currentUser.uid}`;
    const registrationRef = doc(db, "event_registrations", registrationDocId);
    await deleteDoc(registrationRef);

    registeredEventIds.delete(selectedEvent.id);
    await loadStudentVisibleEvents(currentStudentProfile || {});
    applyModalActionButtonsState(selectedEvent);

    window.alert(t("dashboard.alerts.unregisterSuccess"));
  } catch (error) {
    console.error("Unregister event error:", error);
    window.alert(getUnregisterErrorMessage(error));
  } finally {
    registerInFlight = false;
    registrationActionType = null;
    applyModalActionButtonsState(selectedEvent);
  }
}

if (logoutButton) {
  logoutButton.addEventListener("click", async () => {
    try {
      clearActiveRole();
      await signOut(auth);
      window.location.href = "index.html";
    } catch (error) {
      console.error("Logout error:", error);
    }
  });
}

setupLanguageSwitcher();
setupDrawer();

if (closeEventModalBtn) {
  closeEventModalBtn.addEventListener("click", closeEventModal);
}

if (eventModalBackdrop) {
  eventModalBackdrop.addEventListener("click", closeEventModal);
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && eventModal.classList.contains("open")) {
    closeEventModal();
  }
});

if (registerEventBtn) {
  registerEventBtn.addEventListener("click", async () => {
    await registerToSelectedEvent();
  });
}

if (unregisterEventBtn) {
  unregisterEventBtn.addEventListener("click", async () => {
    await unregisterFromSelectedEvent();
  });
}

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

    const isStudentCompleted = studentProfileData?.onboardingCompleted === true;
    if (!isStudentCompleted) {
      window.location.href = "info.html";
      return;
    }

    const firstName = getFirstName(userData, studentProfileData, user.email);
    currentWelcomeName = firstName;
    updateWelcomeText();
    currentStudentProfile = studentProfileData || {};

    await loadStudentRegistrations(user.uid);
    await loadStudentVisibleEvents(studentProfileData || {});
  } catch (error) {
    console.error("Dashboard auth check error:", error);
    window.location.href = "index.html";
  }
});
