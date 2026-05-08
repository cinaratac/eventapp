<?php
session_start();
// Eğer kullanıcı giriş yapmamışsa veya rolü öğrenci değilse ana sayfaya (index.php) gönder
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'student') {
    header("Location: index.php");
    exit;
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Randevularim | EventApp</title>
  <link rel="stylesheet" href="css/student-appointments.css">
</head>
<body data-i18n-page-title="page.studentAppointments.title">
  <header class="appointments-navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p id="studentIdentity" class="identity-line" data-i18n="studentAppointments.identityLoading">Kayitlar yukleniyor...</p>
    </div>
    <a href="index.php" class="back-link" data-i18n="common.backToPanel">Panele Don</a>
    <a href="logout.php" class="back-link" style="background-color: #f44336; margin-left: 10px;">Cikis Yap</a>
  </header>

  <main class="appointments-main">
    <section class="hero">
      <h1 class="wave-float" data-i18n="studentAppointments.hero.title">Randevularim</h1>
      <p class="wave-float delay" data-i18n="studentAppointments.hero.subtitle">Kaydoldugun etkinlikleri buradan takip edebilirsin.</p>
    </section>

    <section class="appointments-section">
      <div class="section-head">
        <h2 data-i18n="studentAppointments.active.title">Aktif Randevularim</h2>
        <span id="activeAppointmentCount" class="count-pill">0</span>
      </div>
      <div id="activeAppointmentsGrid" class="appointments-grid"></div>
    </section>

    <section class="appointments-section">
      <div class="section-head">
        <h2 data-i18n="studentAppointments.past.title">Gecmis Randevularim</h2>
        <span id="pastAppointmentCount" class="count-pill muted">0</span>
      </div>
      <div id="pastAppointmentsGrid" class="appointments-grid"></div>
    </section>

    <p id="appointmentsFeedback" class="feedback" hidden></p>
  </main>

  <div id="appointmentModalBackdrop" class="appointment-modal-backdrop" hidden></div>
  <section id="appointmentModal" class="appointment-modal" aria-hidden="true" role="dialog" aria-label="Randevu Detayi" data-i18n-aria-label="studentAppointments.modal.ariaLabel">
    <button id="closeAppointmentModal" class="close-appointment-modal" type="button" aria-label="Kapat" data-i18n-aria-label="common.close">&times;</button>
    <img id="modalAppointmentImage" class="modal-appointment-image" alt="Etkinlik gorseli">
    <h2 id="modalAppointmentTitle"></h2>
    <p id="modalAppointmentMeta" class="modal-meta"></p>
    <p id="modalAppointmentDesc" class="modal-desc"></p>
    <p id="modalAppointmentPurpose" class="modal-purpose"></p>
    <div class="modal-actions">
      <button id="generateAppointmentQrBtn" type="button" class="modal-action primary" data-i18n="studentAppointments.modal.generateQr">QR Olustur</button>
    </div>
    <section id="appointmentQrSection" class="appointment-qr-section" hidden>
      <h3 data-i18n="studentAppointments.modal.qrTitle">Etkinlik Giris QR</h3>
      <img id="appointmentQrImage" class="appointment-qr-image" alt="Etkinlik giris QR">
      <p id="appointmentQrHint" class="appointment-qr-hint" data-i18n="studentAppointments.modal.qrHint">Bu QR kodu kulup gorevlisine okut.</p>
    </section>
  </section>

 

</body>
</html>

