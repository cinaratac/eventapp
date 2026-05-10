<?php
session_start();
require_once 'db.php';

// Güvenlik: Eğer kullanıcı giriş yapmamışsa veya rolü öğrenci değilse ana sayfaya gönder
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'student') {
    header("Location: index.php");
    exit;
}

$student_id = $_SESSION['kullanici_id'];

// Öğrencinin profil bilgilerini çek (Hoşgeldin mesajı için)
$profil_sorgu = $db->prepare("SELECT first_name, last_name FROM student_profiles WHERE user_id = ?");
$profil_sorgu->execute([$student_id]);
$profil = $profil_sorgu->fetch(PDO::FETCH_ASSOC);
$ogrenci_isim = $profil ? htmlspecialchars($profil['first_name'] . ' ' . $profil['last_name']) : 'Öğrenci ID: ' . $student_id;

// Öğrencinin KAYITLI OLDUĞU etkinlikleri çekiyoruz (JOIN kullanarak iki tabloyu birleştiriyoruz)
$sorgu = $db->prepare("
    SELECT e.* FROM events e 
    INNER JOIN event_registrations er ON e.id = er.event_id 
    WHERE er.student_id = ? 
    ORDER BY e.deadline ASC
");
$sorgu->execute([$student_id]);
$kayitli_etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);

// Etkinlikleri tarihine göre Aktif ve Geçmiş olarak ikiye ayırıyoruz
$aktif_randevular = [];
$gecmis_randevular = [];

$su_an = time();

foreach($kayitli_etkinlikler as $etkinlik) {
    // Veritabanındaki 'deadline' tarihini zaman damgasına çeviriyoruz
    $deadline_time = strtotime($etkinlik['deadline']);
    
    if ($deadline_time && $deadline_time < $su_an) {
        // Tarihi geçmiş
        $gecmis_randevular[] = $etkinlik;
    } else {
        // Hala aktif
        $aktif_randevular[] = $etkinlik;
    }
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Randevularim | EventApp</title>
  <link rel="stylesheet" href="css/student-appointments.css">
  <style>
      /* Kart tasarımları için yedek inline-class'lar */
      .appointment-card { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); cursor: pointer; transition: transform 0.3s; display: flex; flex-direction: column; }
      .appointment-card:hover { transform: translateY(-5px); }
      .appointment-card img { width: 100%; height: 160px; object-fit: cover; }
      .appointment-content { padding: 15px; }
      .appointments-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 20px; margin-top: 15px; }
      
      /* Modal Fixes */
      .appointment-modal { display: none; position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); background: white; padding: 25px; border-radius: 12px; z-index: 1000; width: 90%; max-width: 400px; box-shadow: 0 10px 30px rgba(0,0,0,0.3); text-align: center; }
      .appointment-modal-backdrop { display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); z-index: 999; }
      .modal-appointment-image { width: 100%; height: 180px; object-fit: cover; border-radius: 8px; margin-bottom: 15px; }
      .modal-action.primary { background: #4285f4; color: white; border: none; padding: 12px; width: 100%; border-radius: 6px; font-weight: bold; cursor: pointer; margin-top: 15px; }
      .appointment-qr-image { width: 200px; height: 200px; margin: 15px auto; display: block; border: 1px solid #ddd; padding: 10px; border-radius: 10px; }
  </style>
</head>
<body>
  <header class="appointments-navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p id="studentIdentity" class="identity-line"><?php echo $ogrenci_isim; ?></p>
    </div>
    <a href="dashboard.php" class="back-link">Keşfet'e Dön</a>
    <a href="logout.php" class="back-link" style="background-color: #f44336; margin-left: 10px; color: white;">Çıkış Yap</a>
  </header>

  <main class="appointments-main">
    <section class="hero">
      <h1 class="wave-float">Randevularim</h1>
      <p class="wave-float delay">Kaydoldugun etkinlikleri buradan takip edebilirsin.</p>
    </section>

    <section class="appointments-section" style="padding: 20px;">
      <div class="section-head" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #eee; padding-bottom: 10px;">
        <h2>Aktif Randevularim</h2>
        <span class="count-pill" style="background: #e8f5e9; color: #2e7d32; padding: 5px 15px; border-radius: 20px; font-weight: bold;">
            <?php echo count($aktif_randevular); ?>
        </span>
      </div>
      
      <div class="appointments-grid">
          <?php if(count($aktif_randevular) > 0): ?>
              <?php foreach($aktif_randevular as $etkinlik): 
                  $title = htmlspecialchars($etkinlik['title'], ENT_QUOTES);
                  $img = !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200?text=Etkinlik';
                  $qrPayload = base64_encode(json_encode(["studentId" => $student_id, "eventId" => $etkinlik['id']]));
                  $qrToken = "EVAPPQR1:" . str_replace(['+', '/', '='], ['-', '_', ''], $qrPayload);
              ?>
                  <div class="appointment-card" onclick="openAppointmentModal('<?php echo $title; ?>', '<?php echo $img; ?>', '<?php echo $etkinlik['deadline']; ?>', '<?php echo $qrToken; ?>')">
                      <img src="<?php echo $img; ?>">
                      <div class="appointment-content">
                          <h3 style="margin:0 0 10px 0; color:#333;"><?php echo $title; ?></h3>
                          <p style="margin:0; font-size:14px; color:#666;">📅 <?php echo $etkinlik['deadline']; ?></p>
                      </div>
                  </div>
              <?php endforeach; ?>
          <?php else: ?>
              <p style="color: #666; margin-top: 15px;">Şu an aktif bir etkinliğiniz bulunmuyor.</p>
          <?php endif; ?>
      </div>
    </section>

    <section class="appointments-section" style="padding: 20px;">
      <div class="section-head" style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #eee; padding-bottom: 10px;">
        <h2>Gecmis Randevularim</h2>
        <span class="count-pill" style="background: #f5f5f5; color: #666; padding: 5px 15px; border-radius: 20px; font-weight: bold;">
            <?php echo count($gecmis_randevular); ?>
        </span>
      </div>
      
      <div class="appointments-grid">
          <?php if(count($gecmis_randevular) > 0): ?>
              <?php foreach($gecmis_randevular as $etkinlik): ?>
                  <div class="appointment-card" style="opacity: 0.7; cursor: default;">
                      <img src="<?php echo !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200'; ?>" style="filter: grayscale(100%);">
                      <div class="appointment-content">
                          <h3 style="margin:0 0 10px 0; color:#333;"><?php echo htmlspecialchars($etkinlik['title']); ?></h3>
                          <p style="margin:0; font-size:14px; color:#666;">Tarihi Geçti: <?php echo $etkinlik['deadline']; ?></p>
                      </div>
                  </div>
              <?php endforeach; ?>
          <?php else: ?>
              <p style="color: #666; margin-top: 15px;">Geçmiş etkinliğiniz bulunmuyor.</p>
          <?php endif; ?>
      </div>
    </section>
  </main>

  <div id="appointmentModalBackdrop" class="appointment-modal-backdrop"></div>
  <section id="appointmentModal" class="appointment-modal">
    <button id="closeAppointmentModal" style="float: right; border: none; background: none; font-size: 24px; cursor: pointer;">&times;</button>
    <img id="modalAppointmentImage" class="modal-appointment-image" src="" alt="Etkinlik">
    <h2 id="modalAppointmentTitle" style="margin-bottom: 10px;"></h2>
    <p id="modalAppointmentMeta" style="color: #666; font-size: 14px; margin-bottom: 20px;"></p>
    
    <button id="generateAppointmentQrBtn" type="button" class="modal-action primary">QR Olustur</button>
    
    <section id="appointmentQrSection" style="display: none; margin-top: 20px;">
      <h3 style="color: #333;">Etkinlik Giris Biletiniz</h3>
      <img id="appointmentQrImage" class="appointment-qr-image" src="">
      <p style="font-size: 13px; color: #888;">Bu QR kodu kulup gorevlisine okut.</p>
    </section>
  </section>

  <script>
    const modalBackdrop = document.getElementById('appointmentModalBackdrop');
    const modal = document.getElementById('appointmentModal');
    const qrBtn = document.getElementById('generateAppointmentQrBtn');
    const qrSection = document.getElementById('appointmentQrSection');

    function openAppointmentModal(title, img, deadline, qrToken) {
        document.getElementById('modalAppointmentTitle').innerText = title;
        document.getElementById('modalAppointmentImage').src = img;
        document.getElementById('modalAppointmentMeta').innerText = "Tarih: " + deadline;
        
        // Modal her açıldığında QR'ı gizle ve "QR Oluştur" butonunu tekrar göster
        qrSection.style.display = 'none';
        qrBtn.style.display = 'block';

        // QR oluşturma butonuna tıklanınca api üzerinden karekodu çek
        qrBtn.onclick = function() {
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(qrToken)}`;
            document.getElementById('appointmentQrImage').src = qrUrl;
            qrSection.style.display = 'block';
            qrBtn.style.display = 'none'; // Butonu gizle
        };

        modalBackdrop.style.display = 'block';
        modal.style.display = 'block';
    }

    // Modalı Kapatma
    document.getElementById('closeAppointmentModal').onclick = function() {
        modalBackdrop.style.display = 'none';
        modal.style.display = 'none';
    };
    
    modalBackdrop.onclick = function() {
        modalBackdrop.style.display = 'none';
        modal.style.display = 'none';
    };
  </script>
</body>
</html>