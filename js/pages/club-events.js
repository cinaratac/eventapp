import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "../core/firebase.js";
import { formatDeadline, isPastEvent } from "../modules/events/event-utils.js";
import { getRouteByRoleAndStatus, resolvePreferredRole, setActiveRole } from "../modules/auth/role-session.js";
import { parseCheckinQrToken } from "../modules/events/checkin-qr.js";

const clubIdentity = document.getElementById("clubIdentity");
const activeCountEl = document.getElementById("activeCount");
const pastCountEl = document.getElementById("pastCount");
const activeEventsGrid = document.getElementById("activeEventsGrid");
const pastEventsGrid = document.getElementById("pastEventsGrid");
const feedback = document.getElementById("eventsFeedback");
const eventModalBackdrop = document.getElementById("eventModalBackdrop");
const eventModal = document.getElementById("eventModal");
const closeEventModalBtn = document.getElementById("closeEventModal");
const modalEventImage = document.getElementById("modalEventImage");
const modalEventTitle = document.getElementById("modalEventTitle");
const modalEventMeta = document.getElementById("modalEventMeta");
const modalEventDesc = document.getElementById("modalEventDesc");
const modalEventPurpose = document.getElementById("modalEventPurpose");
const viewStudentsBtn = document.getElementById("viewStudentsBtn");
const downloadStudentsBtn = document.getElementById("downloadStudentsBtn");
const scanQrBtn = document.getElementById("scanQrBtn");
const toggleRegistrationsBtn = document.getElementById("toggleRegistrationsBtn");
const qrScannerSection = document.getElementById("qrScannerSection");
const qrScannerVideo = document.getElementById("qrScannerVideo");
const qrScannerStatus = document.getElementById("qrScannerStatus");
const stopQrScanBtn = document.getElementById("stopQrScanBtn");
const manualQrInput = document.getElementById("manualQrInput");
const manualQrSubmitBtn = document.getElementById("manualQrSubmitBtn");
const studentsSection = document.getElementById("studentsSection");
const studentsCountPill = document.getElementById("studentsCountPill");
const studentsTableBody = document.getElementById("studentsTableBody");
const studentsEmptyState = document.getElementById("studentsEmptyState");

let currentUser = null;
let selectedEvent = null;
let selectedEventRegistrations = [];
let loadedRegistrationsForEventId = null;
let qrScanRunning = false;
let qrScanFrameId = 0;
let qrScanBusy = false;
let qrScanStream = null;
let qrDetector = null;

function setFeedback(message, isError = false) {
  feedback.hidden = !message;
  feedback.textContent = message;
  feedback.classList.toggle("error", isError);
  feedback.classList.toggle("success", !isError && Boolean(message));
}

function getScopeLabel(event) {
  if (event.targetScope === "department") return "Bolum + Universite";
  if (event.targetScope === "university") return "Universiteye Ozel";
  return "Herkese Acik";
}

function createEmptyState(message) {
  const empty = document.createElement("article");
  empty.className = "empty-state";
  empty.textContent = message;
  return empty;
}

function getStatusLabel(event) {
  if (isPastEvent(event)) return "Gecmis Etkinlik";
  if (event.registrationClosed === true) return "Basvuru Kapali";
  return "Basvuru Acik";
}

function formatDateTime(valueMs) {
  if (!valueMs) return "-";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(valueMs));
}

function getStudentName(registration) {
  if (registration.studentName) return registration.studentName;

  const first = registration.studentFirstName || "";
  const last = registration.studentLastName || "";
  const full = `${first} ${last}`.trim();
  if (full) return full;

  if (registration.studentEmail) {
    return String(registration.studentEmail).split("@")[0];
  }

  return "Ogrenci";
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeFileName(text) {
  return String(text || "etkinlik")
    .trim()
    .toLocaleLowerCase("tr")
    .replace(/[^a-z0-9\s_-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "etkinlik";
}

function clearStudentsTable() {
  studentsTableBody.innerHTML = "";
  studentsCountPill.textContent = "0";
  studentsEmptyState.hidden = true;
}

function setQrScannerVisible(visible) {
  if (!qrScannerSection) return;
  qrScannerSection.hidden = !visible;
}

function setQrScannerStatus(message, tone = "default") {
  if (!qrScannerStatus) return;

  qrScannerStatus.textContent = message;
  qrScannerStatus.classList.remove("error", "success");

  if (tone === "error") qrScannerStatus.classList.add("error");
  if (tone === "success") qrScannerStatus.classList.add("success");
}

function updateScanQrButtonState(eventData) {
  if (!scanQrBtn) return;

  const canScan = Boolean(eventData && !isPastEvent(eventData) && !qrScanRunning);
  scanQrBtn.disabled = !canScan;
}

function stopQrScanner() {
  qrScanRunning = false;
  qrScanBusy = false;
  qrDetector = null;

  if (qrScanFrameId) {
    cancelAnimationFrame(qrScanFrameId);
    qrScanFrameId = 0;
  }

  if (qrScanStream) {
    qrScanStream.getTracks().forEach((track) => track.stop());
    qrScanStream = null;
  }

  if (qrScannerVideo) {
    qrScannerVideo.pause();
    qrScannerVideo.srcObject = null;
  }

  updateScanQrButtonState(selectedEvent);
}

function findRegistrationByPayload(payload, registrations) {
  if (!payload || !Array.isArray(registrations)) return null;

  if (payload.registrationId) {
    const byRegistrationId = registrations.find((registration) => registration.id === payload.registrationId);
    if (byRegistrationId) return byRegistrationId;
  }

  if (payload.studentId) {
    const byStudentId = registrations.find((registration) => registration.studentId === payload.studentId);
    if (byStudentId) return byStudentId;
  }

  if (payload.studentEmail) {
    const normalizedEmail = String(payload.studentEmail).trim().toLowerCase();
    return registrations.find((registration) => (
      String(registration.studentEmail || "").trim().toLowerCase() === normalizedEmail
    )) || null;
  }

  return null;
}

function setStudentsSectionVisible(visible) {
  studentsSection.hidden = !visible;
}

function updateToggleRegistrationsButtonState(eventData) {
  if (!toggleRegistrationsBtn) return;

  toggleRegistrationsBtn.classList.remove("danger", "success");

  if (!eventData || isPastEvent(eventData) || eventData.registrationClosed === true) {
    toggleRegistrationsBtn.disabled = true;
    toggleRegistrationsBtn.textContent = "Kayitlar Durduruldu";
    toggleRegistrationsBtn.classList.add("success");
    return;
  }

  toggleRegistrationsBtn.disabled = false;
  toggleRegistrationsBtn.textContent = "Kayitlari Durdur";
  toggleRegistrationsBtn.classList.add("danger");
}

function refreshModalMeta(eventData) {
  if (!eventData) return;

  const deadlineLabel = formatDeadline(eventData.deadlineAtMs);
  const statusLabel = getStatusLabel(eventData);
  const targetUniversity = eventData.targetUniversity || "Tum Universiteler";
  const targetDepartment = eventData.targetDepartment || "Tum Bolumler";
  const feeInfo = eventData.feeInfo || "-";
  const quota = eventData.quota || "-";

  modalEventMeta.textContent = `${statusLabel} | ${getScopeLabel(eventData)} | Son basvuru: ${deadlineLabel} | Ucret: ${feeInfo} | Kota: ${quota} | Hedef: ${targetUniversity} / ${targetDepartment} / ${eventData.targetSector || "-"}`;
}

function openEventModal(event) {
  stopQrScanner();
  selectedEvent = { ...event };
  selectedEventRegistrations = [];
  loadedRegistrationsForEventId = null;
  clearStudentsTable();
  setStudentsSectionVisible(false);
  setQrScannerVisible(false);
  if (manualQrInput) manualQrInput.value = "";
  setQrScannerStatus("Kamerayi QR koda tut.");

  modalEventImage.src = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";
  modalEventTitle.textContent = event.title || "Etkinlik";
  modalEventDesc.textContent = event.description || "Aciklama bulunmuyor.";
  modalEventPurpose.textContent = `Amac: ${event.purpose || "-"}`;
  refreshModalMeta(event);
  updateToggleRegistrationsButtonState(event);
  updateScanQrButtonState(event);

  eventModalBackdrop.hidden = false;
  eventModal.classList.add("open");
  eventModal.setAttribute("aria-hidden", "false");
}

function closeEventModal() {
  stopQrScanner();
  selectedEvent = null;
  selectedEventRegistrations = [];
  loadedRegistrationsForEventId = null;
  clearStudentsTable();
  setStudentsSectionVisible(false);
  setQrScannerVisible(false);
  if (manualQrInput) manualQrInput.value = "";
  eventModal.classList.remove("open");
  eventModal.setAttribute("aria-hidden", "true");
  eventModalBackdrop.hidden = true;
}

function createCard(event, canDeleteGlobally) {
  const card = document.createElement("article");
  card.className = "event-card";

  const imageUrl = event.imageUrl || "https://placehold.co/1200x675?text=EventApp";
  const deadlineLabel = formatDeadline(event.deadlineAtMs);
  const targetUniversity = event.targetUniversity || "Tum Universiteler";
  const targetDepartment = event.targetDepartment || "Tum Bolumler";
  const statusLabel = getStatusLabel(event);

  const deleteLabel = canDeleteGlobally
    ? "Etkinligi Sil (Her Yerden)"
    : "Kulup Listesinden Kaldir";

  card.innerHTML = `
    <img class="event-image" src="${imageUrl}" alt="${event.title}">
    <div class="event-body">
      <div class="event-top">
        <h3 class="event-title">${event.title}</h3>
        <span class="scope-pill">${getScopeLabel(event)}</span>
      </div>
      <span class="event-date">${deadlineLabel}</span>
      <p class="meta">${statusLabel} | Ucret: ${event.feeInfo} | Kota: ${event.quota}</p>
      <p class="meta">Hedef: ${targetUniversity} / ${targetDepartment}</p>
      <button type="button" class="delete-button">${deleteLabel}</button>
    </div>
  `;

  card.addEventListener("click", () => {
    openEventModal(event);
  });

  const deleteButton = card.querySelector(".delete-button");
  deleteButton.addEventListener("click", async (clickEvent) => {
    clickEvent.stopPropagation();

    const shouldDelete = window.confirm("Bu etkinligi silmek istedigine emin misin?");
    if (!shouldDelete) return;

    deleteButton.disabled = true;
    deleteButton.textContent = "Isleniyor...";

    try {
      if (canDeleteGlobally) {
        await deleteDoc(doc(db, "events", event.id));
        setFeedback("Etkinlik tum kullanicilardan kaldirildi.");
      } else {
        await updateDoc(doc(db, "events", event.id), {
          hiddenFromClubList: true,
          updatedAt: serverTimestamp()
        });
        setFeedback("Gecmis etkinlik kulup listesinden kaldirildi.");
      }

      await loadClubEvents();
    } catch (error) {
      console.error("Delete event error:", error);
      setFeedback("Etkinlik silinemedi. Lutfen tekrar dene.", true);
      deleteButton.disabled = false;
      deleteButton.textContent = deleteLabel;
    }
  });

  return card;
}

function renderEvents(events) {
  activeEventsGrid.innerHTML = "";
  pastEventsGrid.innerHTML = "";

  const visibleEvents = events.filter((event) => event.hiddenFromClubList !== true);
  const activeEvents = visibleEvents
    .filter((event) => !isPastEvent(event))
    .sort((a, b) => Number(a.deadlineAtMs || 0) - Number(b.deadlineAtMs || 0));
  const pastEvents = visibleEvents
    .filter((event) => isPastEvent(event))
    .sort((a, b) => Number(b.deadlineAtMs || 0) - Number(a.deadlineAtMs || 0));

  activeCountEl.textContent = String(activeEvents.length);
  pastCountEl.textContent = String(pastEvents.length);

  if (activeEvents.length === 0) {
    activeEventsGrid.appendChild(createEmptyState("Aktif etkinlik bulunmuyor. Yeni etkinlik olusturabilirsin."));
  } else {
    activeEvents.forEach((event) => {
      activeEventsGrid.appendChild(createCard(event, true));
    });
  }

  if (pastEvents.length === 0) {
    pastEventsGrid.appendChild(createEmptyState("Gecmis etkinlik bulunmuyor."));
  } else {
    pastEvents.forEach((event) => {
      pastEventsGrid.appendChild(createCard(event, false));
    });
  }
}

async function loadClubEvents() {
  const eventsQuery = query(
    collection(db, "events"),
    where("clubId", "==", currentUser.uid)
  );

  const snap = await getDocs(eventsQuery);
  const events = snap.docs.map((eventDoc) => ({
    id: eventDoc.id,
    ...eventDoc.data()
  }));

  renderEvents(events);
}

function renderStudentsTable(registrations) {
  studentsTableBody.innerHTML = "";
  studentsCountPill.textContent = String(registrations.length);

  if (registrations.length === 0) {
    studentsEmptyState.hidden = false;
    return;
  }

  studentsEmptyState.hidden = true;

  registrations.forEach((registration) => {
    const row = document.createElement("tr");
    if (registration.checkedInAtMs) {
      row.classList.add("checked-in");
    }

    const dateLabel = formatDateTime(Number(registration.registeredAtMs || 0));
    const checkedInBadge = registration.checkedInAtMs ? " | Giris Onayli" : "";

    row.innerHTML = `
      <td>${getStudentName(registration)}</td>
      <td>${registration.studentEmail || "-"}</td>
      <td>${registration.studentPhone || "-"}</td>
      <td>${registration.studentUniversity || "-"}</td>
      <td>${registration.studentDepartment || "-"}</td>
      <td>${dateLabel}${checkedInBadge}</td>
    `;

    studentsTableBody.appendChild(row);
  });
}

async function loadEventRegistrations(eventId) {
  const registrationsQuery = query(
    collection(db, "event_registrations"),
    where("eventId", "==", eventId)
  );

  const registrationsSnap = await getDocs(registrationsQuery);

  return registrationsSnap.docs
    .map((registrationDoc) => ({
      id: registrationDoc.id,
      ...registrationDoc.data()
    }))
    .sort((a, b) => Number(b.registeredAtMs || 0) - Number(a.registeredAtMs || 0));
}

async function ensureSelectedEventRegistrationsLoaded() {
  if (!selectedEvent?.id) return [];

  if (loadedRegistrationsForEventId === selectedEvent.id) {
    return selectedEventRegistrations;
  }

  const registrations = await loadEventRegistrations(selectedEvent.id);
  selectedEventRegistrations = registrations;
  loadedRegistrationsForEventId = selectedEvent.id;

  return registrations;
}

async function processScannedQrToken(rawToken) {
  if (!selectedEvent?.id) {
    setQrScannerStatus("Etkinlik secimi bulunamadi.", "error");
    return false;
  }

  const payload = parseCheckinQrToken(rawToken);
  if (!payload || payload.type !== "event-checkin") {
    setQrScannerStatus("QR kod EventApp giris kodu degil.", "error");
    return false;
  }

  if (!payload.eventId || payload.eventId !== selectedEvent.id) {
    setQrScannerStatus("Bu QR kod baska bir etkinlige ait.", "error");
    return false;
  }

  const registrations = await ensureSelectedEventRegistrationsLoaded();
  const targetRegistration = findRegistrationByPayload(payload, registrations);

  if (!targetRegistration) {
    setQrScannerStatus("Bu ogrencinin kaydi bu etkinlikte bulunamadi.", "error");
    return false;
  }

  if (targetRegistration.checkedInAtMs) {
    setQrScannerStatus(`${getStudentName(targetRegistration)} zaten giris yapmis.`, "success");
    setStudentsSectionVisible(true);
    renderStudentsTable(registrations);
    return true;
  }

  const checkedInAtMs = Date.now();

  await updateDoc(doc(db, "event_registrations", targetRegistration.id), {
    checkedInAtMs,
    checkedInAt: serverTimestamp(),
    checkedInByClubId: currentUser.uid,
    updatedAt: serverTimestamp()
  });

  selectedEventRegistrations = registrations.map((registration) => (
    registration.id === targetRegistration.id
      ? {
          ...registration,
          checkedInAtMs,
          checkedInByClubId: currentUser.uid
        }
      : registration
  ));
  loadedRegistrationsForEventId = selectedEvent.id;

  setStudentsSectionVisible(true);
  renderStudentsTable(selectedEventRegistrations);
  setQrScannerStatus(`${getStudentName(targetRegistration)} icin giris onaylandi.`, "success");
  setFeedback(`${getStudentName(targetRegistration)} icin etkinlik girisi alindi.`);
  return true;
}

async function startQrScanner() {
  if (!selectedEvent || isPastEvent(selectedEvent)) {
    setFeedback("QR okutma sadece devam eden/yaklasan etkinliklerde kullanilabilir.", true);
    return;
  }

  if (!window.isSecureContext) {
    setQrScannerVisible(true);
    setQrScannerStatus("Kamera taramasi icin HTTPS veya localhost gereklidir. Asagidaki alana QR metnini yapistir.", "error");
    return;
  }

  if (!("BarcodeDetector" in window)) {
    setQrScannerVisible(true);
    setQrScannerStatus("Bu tarayicida otomatik QR tarama desteklenmiyor. Asagidaki alana QR metnini yapistir.", "error");
    return;
  }

  setQrScannerVisible(true);
  setQrScannerStatus("Kamera aciliyor...");

  stopQrScanner();

  try {
    const supportedFormats = await window.BarcodeDetector.getSupportedFormats();
    if (!supportedFormats.includes("qr_code")) {
      setQrScannerStatus("Bu cihaz QR taramayi desteklemiyor. Asagidaki alana QR metnini yapistir.", "error");
      return;
    }

    qrDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
    qrScanStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" }
      },
      audio: false
    });

    qrScannerVideo.srcObject = qrScanStream;
    await qrScannerVideo.play();

    qrScanRunning = true;
    updateScanQrButtonState(selectedEvent);
    setQrScannerStatus("Kamerayi ogrencinin QR koduna tut.");

    const detectFrame = async () => {
      if (!qrScanRunning || !qrDetector) return;

      if (qrScannerVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !qrScanBusy) {
        qrScanBusy = true;

        try {
          const codes = await qrDetector.detect(qrScannerVideo);
          if (codes.length > 0 && codes[0]?.rawValue) {
            const handled = await processScannedQrToken(codes[0].rawValue);
            if (handled) {
              stopQrScanner();
              return;
            }
          }
        } catch (error) {
          console.error("QR detect error:", error);
        } finally {
          qrScanBusy = false;
        }
      }

      qrScanFrameId = requestAnimationFrame(detectFrame);
    };

    qrScanFrameId = requestAnimationFrame(detectFrame);
  } catch (error) {
    console.error("QR scanner start error:", error);
    stopQrScanner();
    setQrScannerStatus("Kamera acilamadi. Kamera iznini kontrol et veya kodu manuel yapistir.", "error");
  }
}

function buildExcelXmlRow(cells) {
  const rowCells = cells.map((cellValue) => {
    const value = escapeXml(cellValue);
    return `<Cell><Data ss:Type="String">${value}</Data></Cell>`;
  }).join("");

  return `<Row>${rowCells}</Row>`;
}

function buildRegistrationsExcelXml(eventData, registrations) {
  const headers = ["Ad Soyad", "E-posta", "Telefon", "Universite", "Bolum", "Kayit Tarihi"];
  const rows = registrations.map((registration) => ([
    getStudentName(registration),
    registration.studentEmail || "",
    registration.studentPhone || "",
    registration.studentUniversity || "",
    registration.studentDepartment || "",
    formatDateTime(Number(registration.registeredAtMs || 0))
  ]));

  const summaryRows = [
    ["Etkinlik Raporu", "", "", "", "", ""],
    ["Etkinlik Adi", eventData?.title || "Etkinlik", "", "", "", ""],
    ["Kulup", eventData?.clubName || "Kulup", "", "", "", ""],
    ["Kayitli Ogrenci Sayisi", String(registrations.length), "", "", "", ""],
    ["Rapor Tarihi", formatDateTime(Date.now()), "", "", "", ""],
    ["", "", "", "", "", ""]
  ];

  const allRows = [
    ...summaryRows,
    headers,
    ...rows
  ];

  const xmlRows = allRows.map((row) => buildExcelXmlRow(row)).join("");

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Kayitli Ogrenciler">
    <Table>
      <Column ss:AutoFitWidth="0" ss:Width="180"/>
      <Column ss:AutoFitWidth="0" ss:Width="260"/>
      <Column ss:AutoFitWidth="0" ss:Width="160"/>
      <Column ss:AutoFitWidth="0" ss:Width="260"/>
      <Column ss:AutoFitWidth="0" ss:Width="220"/>
      <Column ss:AutoFitWidth="0" ss:Width="190"/>
      ${xmlRows}
    </Table>
  </Worksheet>
</Workbook>`;
}

function downloadRegistrationsAsExcel(eventData, registrations) {
  const excelXml = buildRegistrationsExcelXml(eventData, registrations);
  const blob = new Blob([excelXml], { type: "application/vnd.ms-excel;charset=utf-8;" });
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const fileName = `${sanitizeFileName(eventData?.title || "etkinlik")}-kayitli-ogrenciler.xls`;

  link.href = downloadUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(downloadUrl);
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

    const clubName = clubProfileData?.clubName || "Kulup";
    clubIdentity.textContent = `${clubName} | ${user.email || ""}`;

    await loadClubEvents();
  } catch (error) {
    console.error("Club events load error:", error);
    setFeedback("Etkinlikler yuklenirken bir hata olustu.", true);
  }
});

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

if (viewStudentsBtn) {
  viewStudentsBtn.addEventListener("click", async () => {
    if (!selectedEvent?.id) return;

    viewStudentsBtn.disabled = true;
    const defaultLabel = "Ogrencileri Goruntule";
    viewStudentsBtn.textContent = "Yukleniyor...";

    try {
      const registrations = await ensureSelectedEventRegistrationsLoaded();
      renderStudentsTable(registrations);
      setStudentsSectionVisible(true);
    } catch (error) {
      console.error("Load students error:", error);
      setFeedback("Ogrenci listesi yuklenemedi. Lutfen tekrar dene.", true);
    } finally {
      viewStudentsBtn.disabled = false;
      viewStudentsBtn.textContent = defaultLabel;
    }
  });
}

if (downloadStudentsBtn) {
  downloadStudentsBtn.addEventListener("click", async () => {
    if (!selectedEvent?.id) return;

    downloadStudentsBtn.disabled = true;
    const defaultLabel = "Excel Indir";
    downloadStudentsBtn.textContent = "Hazirlaniyor...";

    try {
      const registrations = await ensureSelectedEventRegistrationsLoaded();

      if (registrations.length === 0) {
        window.alert("Bu etkinlik icin indirilecek ogrenci kaydi bulunmuyor.");
        return;
      }

      downloadRegistrationsAsExcel(selectedEvent, registrations);
      setFeedback("Ogrenci listesi genisletilmis sutunlarla Excel dosyasi olarak indirildi.");
    } catch (error) {
      console.error("Download students error:", error);
      setFeedback("Excel dosyasi olusturulamadi. Lutfen tekrar dene.", true);
    } finally {
      downloadStudentsBtn.disabled = false;
      downloadStudentsBtn.textContent = defaultLabel;
    }
  });
}

if (scanQrBtn) {
  scanQrBtn.addEventListener("click", async () => {
    scanQrBtn.disabled = true;

    try {
      await startQrScanner();
    } finally {
      updateScanQrButtonState(selectedEvent);
    }
  });
}

if (stopQrScanBtn) {
  stopQrScanBtn.addEventListener("click", () => {
    stopQrScanner();
    setQrScannerStatus("Tarama durduruldu. Yeniden baslatmak icin QR Okut'a tikla.");
  });
}

if (manualQrSubmitBtn) {
  manualQrSubmitBtn.addEventListener("click", async () => {
    const rawToken = String(manualQrInput?.value || "").trim();
    if (!rawToken) {
      setQrScannerStatus("Lutfen QR metnini gir.", "error");
      return;
    }

    manualQrSubmitBtn.disabled = true;
    setQrScannerStatus("Kod isleniyor...");

    try {
      const handled = await processScannedQrToken(rawToken);
      if (handled) {
        stopQrScanner();
      }
    } catch (error) {
      console.error("Manual QR process error:", error);
      setQrScannerStatus("QR kod islenemedi. Tekrar dene.", "error");
    } finally {
      manualQrSubmitBtn.disabled = false;
    }
  });
}

if (toggleRegistrationsBtn) {
  toggleRegistrationsBtn.addEventListener("click", async () => {
    if (!selectedEvent?.id) return;
    if (selectedEvent.registrationClosed === true || isPastEvent(selectedEvent)) return;

    const shouldClose = window.confirm("Bu etkinlik icin kayitlari durdurmak istiyor musun?");
    if (!shouldClose) return;

    toggleRegistrationsBtn.disabled = true;

    try {
      await updateDoc(doc(db, "events", selectedEvent.id), {
        registrationClosed: true,
        registrationClosedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      selectedEvent = {
        ...selectedEvent,
        registrationClosed: true
      };

      refreshModalMeta(selectedEvent);
      updateToggleRegistrationsButtonState(selectedEvent);
      await loadClubEvents();
      setFeedback("Etkinlik kayitlari durduruldu.");
    } catch (error) {
      console.error("Close registrations error:", error);
      setFeedback("Kayitlar durdurulamadi. Lutfen tekrar dene.", true);
      updateToggleRegistrationsButtonState(selectedEvent);
    }
  });
}
