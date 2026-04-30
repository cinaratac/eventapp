import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, getDoc, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { canStudentSeeEvent, formatDeadline, getStudentEventPriority, isPastEvent } from "../modules/events/event-utils.js";
import { clearActiveRole, getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { t } from "../modules/i18n/language.js";

const profileToggle = document.getElementById("profileToggle");
const clubDrawer = document.getElementById("clubDrawer");
const drawerBackdrop = document.getElementById("drawerBackdrop");
const logoutButton = document.getElementById("logoutButton");
const welcomeTextEl = document.getElementById("welcomeText");
const eventsGrid = document.getElementById("clubEventsGrid");
const eventModalBackdrop = document.getElementById("eventModalBackdrop");
const eventModal = document.getElementById("eventModal");
const closeEventModalBtn = document.getElementById("closeEventModal");
const modalEventImage = document.getElementById("modalEventImage");
const modalEventTitle = document.getElementById("modalEventTitle");
const modalEventMeta = document.getElementById("modalEventMeta");
const modalEventDesc = document.getElementById("modalEventDesc");
const modalEventPurpose = document.getElementById("modalEventPurpose");

function renderEmptyState() {
  if (!eventsGrid) return;

  eventsGrid.innerHTML = "";
  const card = document.createElement("article");
  card.className = "event-card empty-card";
  card.innerHTML = `
    <span class="event-date">Bilgi</span>
    <h3>Aktif veya yaklasan etkinlik bulunmuyor</h3>
    <p class="event-desc">Suresi gecen etkinlikleri Etkinliklerim sayfasindaki gecmis bolumunden gorebilirsin.</p>
  `;
  eventsGrid.appendChild(card);
}

function getScopeLabel(event) {
  if (event.targetScope === "department") return "Bolum + Universiteye Ozel";
  if (event.targetScope === "university") return "Universiteye Ozel";
  return "Herkese Acik";
}

function getPriorityLabel(priority) {
  if (priority === 0) return "Oncelik: Alan + Universite";
  if (priority === 1) return "Oncelik: Universite";
  if (priority === 2) return "Oncelik: Alan Uyumu";
  return "Oncelik: Genel";
}

function openEventModal(event, priority = 3) {
  const deadlineLabel = formatDeadline(event.deadlineAtMs);
  const statusLabel = isPastEvent(event) ? "Gecmis Etkinlik" : "Basvuru Acik";
  const feeInfo = event.feeInfo || "-";
  const quota = event.quota || "-";

  modalEventImage.src = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";
  modalEventTitle.textContent = event.title || "Etkinlik";
  modalEventMeta.textContent = `${statusLabel} | ${getScopeLabel(event)} | ${getPriorityLabel(priority)} | Son basvuru: ${deadlineLabel} | Ucret: ${feeInfo} | Kota: ${quota}`;
  modalEventDesc.textContent = event.description || "Aciklama bulunmuyor.";
  modalEventPurpose.textContent = `Amac: ${event.purpose || "-"}`;

  eventModalBackdrop.hidden = false;
  eventModal.classList.add("open");
  eventModal.setAttribute("aria-hidden", "false");
}

function closeEventModal() {
  eventModal.classList.remove("open");
  eventModal.setAttribute("aria-hidden", "true");
  eventModalBackdrop.hidden = true;
}

function getVisibilityRankForSort(event, clubProfile) {
  const pseudoStudentProfile = {
    university: clubProfile?.university || "",
    department: clubProfile?.clubField || ""
  };

  const priority = getStudentEventPriority(event, pseudoStudentProfile);
  const past = isPastEvent(event);
  const deadlineMs = Number(event.deadlineAtMs || 0);

  return {
    priority,
    pastRank: past ? 1 : 0,
    deadlineRank: past ? -deadlineMs : deadlineMs
  };
}

function renderClubEvents(events, clubProfile) {
  if (!eventsGrid) return;

  eventsGrid.innerHTML = "";

  const scored = events
    .map((event) => {
      const ranking = getVisibilityRankForSort(event, clubProfile);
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
    const deadlineLabel = formatDeadline(event.deadlineAtMs);
    const statusLabel = isPastEvent(event) ? "Gecmis Etkinlik" : "Basvuru Acik";
    const imageUrl = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";

    const card = document.createElement("article");
    card.className = "event-card";
    card.innerHTML = `
      <img class="event-image" src="${imageUrl}" alt="${event.title}">
      <span class="event-date">${deadlineLabel}</span>
      <h3>${event.title}</h3>
      <p class="event-meta">${statusLabel} | ${getScopeLabel(event)}</p>
      <p class="event-meta">${getPriorityLabel(priority)}</p>
      <p class="event-meta">Ucret: ${event.feeInfo || "-"} | Kota: ${event.quota || "-"}</p>
    `;

    card.addEventListener("click", () => {
      openEventModal(event, priority);
    });

    eventsGrid.appendChild(card);
  });
}

function openDrawer() {
  clubDrawer.classList.add("open");
  clubDrawer.setAttribute("aria-hidden", "false");
  drawerBackdrop.classList.add("open");
  profileToggle.setAttribute("aria-expanded", "true");
}

function closeDrawer() {
  clubDrawer.classList.remove("open");
  clubDrawer.setAttribute("aria-hidden", "true");
  drawerBackdrop.classList.remove("open");
  profileToggle.setAttribute("aria-expanded", "false");
}

function setupDrawer() {
  if (!profileToggle || !clubDrawer || !drawerBackdrop) return;

  profileToggle.addEventListener("click", (event) => {
    event.stopPropagation();

    const isOpen = clubDrawer.classList.contains("open");
    if (isOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  drawerBackdrop.addEventListener("click", closeDrawer);

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && clubDrawer.classList.contains("open")) {
      closeDrawer();
    }
  });
}

function getClubDisplayName(userData, profileData, fallbackEmail) {
  if (profileData?.clubName) return profileData.clubName;

  if (userData?.clubName) return userData.clubName;

  if (profileData?.clubField) return profileData.clubField;

  if (userData?.displayName) return userData.displayName;

  if (fallbackEmail) return fallbackEmail.split("@")[0];

  return t("clubAccount.fallbackClubName");
}

async function loadClubEvents(clubProfile) {
  const pseudoStudentProfile = {
    university: clubProfile?.university || "",
    department: clubProfile?.clubField || ""
  };

  const snap = await getDocs(collection(db, "events"));

  const events = snap.docs
    .map((eventDoc) => ({ id: eventDoc.id, ...eventDoc.data() }))
    .filter((event) => canStudentSeeEvent(event, pseudoStudentProfile))
    .filter((event) => !isPastEvent(event));

  renderClubEvents(events, clubProfile);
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

    const activeRole = resolvePreferredRole(user.uid, userData) || "club";

    if (activeRole === "student") {
      setActiveRole(user.uid, "student");
      const isStudentCompleted = studentProfileData?.onboardingCompleted === true;
      window.location.href = getRouteByRoleAndStatus("student", isStudentCompleted);
      return;
    }

    setActiveRole(user.uid, "club");

    const isClubCompleted = clubProfileData?.onboardingCompleted === true;
    if (!isClubCompleted) {
      window.location.href = "club-info.html";
      return;
    }

    const clubName = getClubDisplayName(userData, clubProfileData, user.email);
    welcomeTextEl.textContent = t("clubDashboard.welcomeWithName", { name: clubName });

    await loadClubEvents(clubProfileData || {});
  } catch (error) {
    console.error("Club dashboard auth check error:", error);
    window.location.href = "index.html";
  }
});
