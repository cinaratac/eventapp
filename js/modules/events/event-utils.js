function normalizeText(value) {
  return (value || "")
    .replace(/I/g, "i")
    .replace(/\u0131/g, "i")
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function toDeadlineDateInputValue(deadlineAtMs) {
  if (!deadlineAtMs) return "";
  const date = new Date(deadlineAtMs);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDeadlineFromInput(deadlineInput) {
  if (!deadlineInput) return null;
  const date = new Date(`${deadlineInput}T23:59:59`);
  const ms = date.getTime();
  if (Number.isNaN(ms)) return null;
  return ms;
}

export function formatDeadline(deadlineAtMs) {
  if (!deadlineAtMs) return "Tarih belirtilmedi";
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  }).format(new Date(deadlineAtMs));
}

export function isPastEvent(event, now = Date.now()) {
  return Number(event?.deadlineAtMs) > 0 && Number(event.deadlineAtMs) < now;
}

export function isRegistrationClosed(event, now = Date.now()) {
  if (!event) return true;
  return event.registrationClosed === true || isPastEvent(event, now);
}

export function canStudentSeeEvent(event, studentProfile) {
  if (!event) return false;
  if (event.hiddenGlobally === true) return false;

  const scope = event.targetScope || "public";
  const studentUniversity = normalizeText(studentProfile?.university || "");
  const studentDepartment = normalizeText(studentProfile?.department || "");
  const eventUniversity = normalizeText(event.targetUniversity || "");
  const eventDepartment = normalizeText(event.targetDepartment || "");

  if (scope === "public") return true;
  if (scope === "university") return studentUniversity && eventUniversity === studentUniversity;
  if (scope === "department") {
    return studentUniversity && eventUniversity === studentUniversity
      && studentDepartment && eventDepartment === studentDepartment;
  }

  return false;
}

function isDepartmentRelated(event, studentProfile) {
  const studentDepartment = normalizeText(studentProfile?.department || "");
  if (!studentDepartment) return false;

  const eventDepartment = normalizeText(event?.targetDepartment || "");
  const eventSector = normalizeText(event?.targetSector || "");
  const clubField = normalizeText(event?.clubField || "");

  return studentDepartment === eventDepartment
    || studentDepartment === eventSector
    || studentDepartment === clubField;
}

export function getStudentEventPriority(event, studentProfile) {
  const studentUniversity = normalizeText(studentProfile?.university || "");
  const eventUniversity = normalizeText(event?.targetUniversity || event?.clubUniversity || "");
  const sameUniversity = Boolean(studentUniversity) && studentUniversity === eventUniversity;
  const departmentRelated = isDepartmentRelated(event, studentProfile);

  if (departmentRelated && sameUniversity) return 0;
  if (sameUniversity) return 1;
  if (departmentRelated) return 2;
  return 3;
}
