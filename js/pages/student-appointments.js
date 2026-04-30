import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { formatDeadline, isRegistrationClosed } from "../modules/events/event-utils.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { getCurrentLanguage, t } from "../modules/i18n/language.js";
import { buildCheckinQrImageUrl, createCheckinQrToken } from "../modules/events/checkin-qr.js";

const studentIdentity = document.getElementById("studentIdentity");
const activeAppointmentCountEl = document.getElementById("activeAppointmentCount");
const pastAppointmentCountEl = document.getElementById("pastAppointmentCount");
const activeAppointmentsGrid = document.getElementById("activeAppointmentsGrid");
const pastAppointmentsGrid = document.getElementById("pastAppointmentsGrid");
const feedback = document.getElementById("appointmentsFeedback");
const appointmentModalBackdrop = document.getElementById("appointmentModalBackdrop");
const appointmentModal = document.getElementById("appointmentModal");
const closeAppointmentModalBtn = document.getElementById("closeAppointmentModal");
const modalAppointmentImage = document.getElementById("modalAppointmentImage");
const modalAppointmentTitle = document.getElementById("modalAppointmentTitle");
const modalAppointmentMeta = document.getElementById("modalAppointmentMeta");
const modalAppointmentDesc = document.getElementById("modalAppointmentDesc");
const modalAppointmentPurpose = document.getElementById("modalAppointmentPurpose");
const generateAppointmentQrBtn = document.getElementById("generateAppointmentQrBtn");
const appointmentQrSection = document.getElementById("appointmentQrSection");
const appointmentQrImage = document.getElementById("appointmentQrImage");
const appointmentQrHint = document.getElementById("appointmentQrHint");

let selectedModalRegistration = null;
let selectedModalEventData = null;

function setFeedback(message, isError = false) {
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
}

function createEmptyState(message) {
  const empty = document.createElement("article");
  empty.className = "empty-state";
  empty.textContent = message;
  return empty;
}

function formatDateTime(valueMs) {
  if (!valueMs) return "-";
  const locale = getCurrentLanguage() === "en" ? "en-US" : "tr-TR";
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(valueMs));
}

function resolveDisplayEvent(registration, liveEvent) {
  return {
    title: liveEvent?.title || registration.eventTitle || t("dashboard.eventFallback"),
    imageUrl: liveEvent?.imageUrl || registration.eventImageUrl || "https://placehold.co/1200x675?text=EventApp",
    clubName: liveEvent?.clubName || registration.clubName || t("dashboard.clubFallback"),
    deadlineAtMs: Number(liveEvent?.deadlineAtMs || registration.deadlineAtMs || 0),
    registrationClosed: liveEvent?.registrationClosed === true,
    description: liveEvent?.description || t("dashboard.modal.noDescription"),
    purpose: liveEvent?.purpose || "-",
    targetScope: liveEvent?.targetScope || "all"
  };
}

function getScopeLabel(event) {
  if (event.targetScope === "department") return t("dashboard.scope.department");
  if (event.targetScope === "university") return t("dashboard.scope.university");
  return t("dashboard.scope.all");
}

function buildStudentCheckinPayload(registration, eventData) {
  return {
    v: 1,
    type: "event-checkin",
    issuedAtMs: Date.now(),
    registrationId: registration.id,
    eventId: registration.eventId,
    studentId: registration.studentId,
    studentEmail: registration.studentEmail || "",
    eventTitle: eventData?.title || registration.eventTitle || ""
  };
}

function openAppointmentModal({ registration, eventData }) {
  if (!appointmentModal || !appointmentModalBackdrop) return;

  const event = resolveDisplayEvent(registration, eventData);
  const expired = isRegistrationClosed(event);
  const statusLabel = expired ? t("dashboard.status.expired") : t("dashboard.status.registered");

  modalAppointmentImage.src = event.imageUrl;
  modalAppointmentTitle.textContent = event.title;
  modalAppointmentMeta.textContent = t("studentAppointments.modal.meta", {
    clubName: event.clubName,
    scope: getScopeLabel(event),
    status: statusLabel,
    deadline: formatDeadline(event.deadlineAtMs),
    registeredAt: formatDateTime(Number(registration.registeredAtMs || 0))
  });
  modalAppointmentDesc.textContent = event.description;
  modalAppointmentPurpose.textContent = t("dashboard.modal.purpose", { purpose: event.purpose });
  selectedModalRegistration = registration;
  selectedModalEventData = eventData;

  if (appointmentQrSection) appointmentQrSection.hidden = true;
  if (appointmentQrImage) appointmentQrImage.removeAttribute("src");
  if (appointmentQrHint) appointmentQrHint.textContent = t("studentAppointments.modal.qrHint");

  appointmentModalBackdrop.hidden = false;
  appointmentModal.classList.add("open");
  appointmentModal.setAttribute("aria-hidden", "false");
}

function closeAppointmentModal() {
  if (!appointmentModal || !appointmentModalBackdrop) return;

  appointmentModal.classList.remove("open");
  appointmentModal.setAttribute("aria-hidden", "true");
  appointmentModalBackdrop.hidden = true;
  selectedModalRegistration = null;
  selectedModalEventData = null;

  if (appointmentQrSection) appointmentQrSection.hidden = true;
  if (appointmentQrImage) appointmentQrImage.removeAttribute("src");
}

function createAppointmentCard({ registration, eventData }) {
    const event = resolveDisplayEvent(registration, eventData);
    const expired = isRegistrationClosed(event);

    const card = document.createElement("article");
    card.className = "appointment-card";
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", "0");
    card.setAttribute("aria-label", t("studentAppointments.card.openAria", { title: event.title }));
    card.innerHTML = `
      <img class="event-image" src="${event.imageUrl}" alt="${event.title}">
      <div class="card-body">
        <h3 class="card-title">${event.title}</h3>
        <p class="meta">${t("studentAppointments.card.club", { clubName: event.clubName })}</p>
        <p class="meta">${t("studentAppointments.card.deadline", { deadline: formatDeadline(event.deadlineAtMs) })}</p>
        <p class="meta">${t("studentAppointments.card.registeredAt", { registeredAt: formatDateTime(Number(registration.registeredAtMs || 0)) })}</p>
        <span class="status-pill ${expired ? "expired" : "active"}">${expired ? t("dashboard.status.expired") : t("dashboard.status.registered")}</span>
      </div>
    `;

    card.addEventListener("click", () => {
      openAppointmentModal({ registration, eventData });
    });

    card.addEventListener("keydown", (eventKey) => {
      if (eventKey.key === "Enter" || eventKey.key === " ") {
        eventKey.preventDefault();
        openAppointmentModal({ registration, eventData });
      }
    });

    return card;
}

function renderAppointmentGroup(gridEl, items, emptyMessage) {
  gridEl.innerHTML = "";

  if (items.length === 0) {
    gridEl.appendChild(createEmptyState(emptyMessage));
    return;
  }

  items.forEach((item) => {
    gridEl.appendChild(createAppointmentCard(item));
  });
}

function renderAppointments(items) {
  const activeItems = items.filter(({ registration, eventData }) => {
    const event = resolveDisplayEvent(registration, eventData);
    return !isRegistrationClosed(event);
  });

  const pastItems = items.filter(({ registration, eventData }) => {
    const event = resolveDisplayEvent(registration, eventData);
    return isRegistrationClosed(event);
  });

  activeAppointmentCountEl.textContent = String(activeItems.length);
  pastAppointmentCountEl.textContent = String(pastItems.length);

  renderAppointmentGroup(
    activeAppointmentsGrid,
    activeItems,
    t("studentAppointments.empty.active")
  );

  renderAppointmentGroup(
    pastAppointmentsGrid,
    pastItems,
    t("studentAppointments.empty.past")
  );
}

async function loadAppointments(userId) {
  const registrationsQuery = query(
    collection(db, "event_registrations"),
    where("studentId", "==", userId)
  );

  const registrationsSnap = await getDocs(registrationsQuery);
  const registrations = registrationsSnap.docs.map((registrationDoc) => ({
    id: registrationDoc.id,
    ...registrationDoc.data()
  }));

  if (registrations.length === 0) {
    renderAppointments([]);
    return;
  }

  const uniqueEventIds = [...new Set(
    registrations
      .map((registration) => registration.eventId)
      .filter(Boolean)
  )];

  const eventDocs = await Promise.all(
    uniqueEventIds.map(async (eventId) => {
      const eventSnap = await getDoc(doc(db, "events", eventId));
      if (!eventSnap.exists()) return null;

      return {
        id: eventSnap.id,
        ...eventSnap.data()
      };
    })
  );

  const eventsById = new Map(
    eventDocs
      .filter(Boolean)
      .map((eventData) => [eventData.id, eventData])
  );

  const enriched = registrations
    .map((registration) => ({
      registration,
      eventData: eventsById.get(registration.eventId) || null
    }))
    .sort((a, b) => {
      const eventA = resolveDisplayEvent(a.registration, a.eventData);
      const eventB = resolveDisplayEvent(b.registration, b.eventData);
      const deadlineA = Number(eventA.deadlineAtMs || 0);
      const deadlineB = Number(eventB.deadlineAtMs || 0);

      if (deadlineA !== deadlineB) return deadlineA - deadlineB;
      return Number(b.registration.registeredAtMs || 0) - Number(a.registration.registeredAtMs || 0);
    });

  renderAppointments(enriched);
}

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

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

    const displayName = studentProfileData?.firstName || userData?.displayName || (user.email || "").split("@")[0] || t("dashboard.studentFallback");
    studentIdentity.textContent = `${displayName} | ${user.email || ""}`;

    await loadAppointments(user.uid);
    setFeedback("");
  } catch (error) {
    console.error("Student appointments load error:", error);
    setFeedback(t("studentAppointments.feedback.loadError"), true);
  }
});

if (closeAppointmentModalBtn) {
  closeAppointmentModalBtn.addEventListener("click", closeAppointmentModal);
}

if (appointmentModalBackdrop) {
  appointmentModalBackdrop.addEventListener("click", closeAppointmentModal);
}

if (generateAppointmentQrBtn) {
  generateAppointmentQrBtn.addEventListener("click", () => {
    if (!selectedModalRegistration) return;

    const payload = buildStudentCheckinPayload(selectedModalRegistration, selectedModalEventData);
    const qrToken = createCheckinQrToken(payload);
    const qrImageUrl = buildCheckinQrImageUrl(qrToken, 320);

    appointmentQrImage.src = qrImageUrl;
    appointmentQrSection.hidden = false;
    appointmentQrHint.textContent = t("studentAppointments.modal.qrHint");
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && appointmentModal?.classList.contains("open")) {
    closeAppointmentModal();
  }
});
