<?php
session_start();
require_once 'db.php';

// Güvenlik: Sadece öğrenciler girebilir
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'student') {
    header("Location: index.php");
    exit;
}

$student_id = $_SESSION['kullanici_id'];
$mesaj = "";

// --- ETKİNLİĞE KAYIT OLMA İŞLEMİ ---
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['kayit_ol'])) {
    $event_id = (int)$_POST['event_id'];
    
    // GÜVENLİK KONTROLÜ: Etkinlik durumu hala 'active' mi?
    $durum_sorgu = $db->prepare("SELECT status FROM events WHERE id = ?");
    $durum_sorgu->execute([$event_id]);
    $etkinlik_durumu = $durum_sorgu->fetchColumn();

    if ($etkinlik_durumu === 'closed') {
        $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; text-align:center;'>❌ Üzgünüz, bu etkinliğin kayıtları durdurulmuştur.</div>";
    } else {
        try {
            $sorgu = $db->prepare("INSERT INTO event_registrations (student_id, event_id) VALUES (?, ?)");
            $sorgu->execute([$student_id, $event_id]);
            $mesaj = "<div style='background-color:#4CAF50; color:white; padding:10px; text-align:center;'>✅ Etkinliğe başarıyla kaydoldunuz!</div>";
        } catch(PDOException $e) {
            $mesaj = "<div style='background-color:#ff9800; color:white; padding:10px; text-align:center;'>⚠️ Zaten bu etkinliğe kayıtlısınız.</div>";
        }
    }
}

// --- ETKİNLİK KAYDINI İPTAL ETME İŞLEMİ ---
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['kaydi_sil'])) {
    $event_id = (int)$_POST['event_id'];
    $sorgu = $db->prepare("DELETE FROM event_registrations WHERE student_id = ? AND event_id = ?");
    $sorgu->execute([$student_id, $event_id]);
    $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; text-align:center;'>🗑️ Etkinlik kaydınız başarıyla iptal edildi.</div>";
}

// Tüm etkinlikleri veritabanından çek
$sorgu = $db->query("SELECT * FROM events ORDER BY created_at DESC");
$etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);

// Öğrencinin halihazırda kayıtlı olduğu etkinlik ID'lerini al
$kayit_sorgu = $db->prepare("SELECT event_id FROM event_registrations WHERE student_id = ?");
$kayit_sorgu->execute([$student_id]);
$kayitli_id_listesi = $kayit_sorgu->fetchAll(PDO::FETCH_COLUMN);
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Ogrenci Paneli | EventApp</title>
  <link rel="stylesheet" href="css/dashboard.css?v=<?php echo time(); ?>">
  <style>
      .drawer-backdrop.active { display: block !important; opacity: 1; z-index: 99; }
      .profile-drawer.open { transform: translateX(0); }
      
      .event-card-php { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); transition: transform 0.3s; display: flex; flex-direction: column; cursor: pointer;}
      .event-card-php:hover { transform: translateY(-5px); }
      .event-card-img { width: 100%; height: 180px; object-fit: cover; }
      .event-card-content { padding: 15px; display: flex; flex-direction: column; flex-grow: 1;}
      .event-card-content h3 { margin: 0 0 10px 0; color: #333; font-size: 18px;}
      .event-card-content p { font-size: 13px; color: #666; margin: 4px 0; }
      .tag-status { display: inline-block; padding: 5px 10px; border-radius: 5px; font-size: 12px; font-weight: bold; margin-top: 10px;}
      .tag-registered { background: #e8f5e9; color: #2e7d32; }
      .tag-open { background: #e3f2fd; color: #1565c0; }
      
      .btn-register { padding: 12px; background: #4285f4; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; width: 100%; transition: 0.2s;}
      .btn-register:hover { background: #3367d6; }
      .btn-danger { background: #f44336; }
      .btn-danger:hover { background: #d32f2f; }
  </style>
</head>
<body>
  <div id="drawerBackdrop" class="drawer-backdrop" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5);"></div>

  <div id="eventModalBackdrop" style="display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6); z-index:100;"></div>
  <div id="eventModal" style="display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:white; padding:20px; border-radius:12px; z-index:101; width:90%; max-width:500px; max-height:90vh; overflow-y:auto; box-shadow: 0 10px 30px rgba(0,0,0,0.3);">
      <button onclick="closeModal()" style="float:right; border:none; background:none; font-size:24px; cursor:pointer; color:#666;">&times;</button>
      <img id="modalImg" src="" style="width:100%; height:200px; object-fit:cover; border-radius:8px;">
      <h2 id="modalTitle" style="margin-top:15px; color:#333;"></h2>
      <p id="modalInfo" style="color:#555; font-size:14px; margin-bottom:15px; line-height:1.6;"></p>

      <div id="modalQrArea" style="display:none; text-align:center; margin:15px 0; padding:15px; background:#f5f5f5; border-radius:8px; border:1px solid #ddd;">
          <h4 style="margin:0 0 10px 0; color:#333;">Giriş Biletin (QR Kod)</h4>
          <img id="modalQrImage" src="" style="width:180px; height:180px; margin:0 auto;">
          <p style="font-size:12px; color:#666; margin-top:10px;">Etkinlik girişinde bu kodu kulüp görevlisine okutun.</p>
      </div>

      <div style="margin-top:20px;">
          <form id="modalRegisterForm" action="dashboard.php" method="POST" style="display:none;">
              <input type="hidden" name="event_id" id="registerEventId">
              <button type="submit" name="kayit_ol" class="btn-register">Etkinliğe Kaydol</button>
          </form>

          <form id="modalUnregisterForm" action="dashboard.php" method="POST" style="display:none;">
              <input type="hidden" name="event_id" id="unregisterEventId">
              <button type="submit" name="kaydi_sil" class="btn-register btn-danger">Kaydı İptal Et</button>
          </form>
      </div>
  </div>

  <header class="navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p id="welcomeText" class="welcome-line">Ogrenci ID: <?php echo $_SESSION['kullanici_id']; ?></p>
    </div>

    <div class="profile-area">
      <button id="profileToggle" class="profile-toggle" type="button">
        <svg viewBox="0 0 24 24" style="width:24px; height:24px; fill:currentColor;">
          <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v3h20v-3c0-3.33-6.67-5-10-5z"></path>
        </svg>
      </button>
    </div>
  </header>

  <aside id="profileDrawer" class="profile-drawer" aria-hidden="true">
    <h3>Ogrenci Menusu</h3>
    <a href="index.php" class="drawer-link">Ana Sayfa</a>
    <a href="dashboard.php" class="drawer-link" style="color: #4285f4; font-weight:bold;">Etkinlik Kesfet</a>
    <a href="student-appointments.php" class="drawer-link">Randevularim</a>
    <a href="logout.php" class="logout-button" style="text-decoration:none; display:block; text-align:center;">Cikis Yap</a>
  </aside>

  <main>
    <?php if(!empty($mesaj)) echo $mesaj; ?>

    <section class="hero">
      <h1 class="animated-text wave-float">Senin Icin Etkinlikler</h1>
      <p class="animated-text wave-float delay">Sehrinde ve universite cevrende katilabilecegin yaklasan etkinlikler.</p>
    </section>

    <section class="events-section">
      <div id="eventsGrid" class="events-grid">
        
        <?php if(count($etkinlikler) > 0): ?>
            <?php foreach($etkinlikler as $etkinlik): 
                $isRegistered = in_array($etkinlik['id'], $kayitli_id_listesi);
                $title = htmlspecialchars($etkinlik['title'], ENT_QUOTES);
                $img = !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200?text=Etkinlik';
                
                // Detaylı bilgi metni
                $infoText = "📅 Son Başvuru: " . $etkinlik['deadline'] . "\\n📍 Alan: " . htmlspecialchars($etkinlik['target_sector'], ENT_QUOTES) . "\\n💰 Ücret: " . ($etkinlik['fee_type'] == 'free' ? 'Ücretsiz' : $etkinlik['fee_amount'] . ' TL');
                
                // Kulüp okuması için özel QR JSON Datası oluşturuyoruz (Eski JS sisteminin aynısı)
                $qrPayload = json_encode([
                    "studentId" => $student_id,
                    "eventId" => $etkinlik['id']
                ]);
                // QR bilgisini Base64'e çevirip başına EVAPPQR1: ekliyoruz
                $qrToken = "EVAPPQR1:" . str_replace(['+', '/', '='], ['-', '_', ''], base64_encode($qrPayload));
            ?>
                <div class="event-card-php" onclick="openModal('<?php echo $etkinlik['id']; ?>', '<?php echo $title; ?>', '<?php echo $img; ?>', '<?php echo $infoText; ?>', <?php echo $isRegistered ? 'true' : 'false'; ?>, '<?php echo $qrToken; ?>')">
                    <img src="<?php echo $img; ?>" class="event-card-img" alt="Etkinlik">
                    <div class="event-card-content">
                        <h3><?php echo $title; ?></h3>
                        <p>📅 <b>Son Başvuru:</b> <?php echo $etkinlik['deadline']; ?></p>
                        <p>📍 <b>Alan:</b> <?php echo htmlspecialchars($etkinlik['target_sector']); ?></p>
                        
                        <?php 
    $isRegistered = in_array($etkinlik['id'], $kayitli_id_listesi);
    $isClosed = ($etkinlik['status'] === 'closed');
?>
<div class="event-card-php" onclick="openModal(..., '<?php echo $etkinlik['status']; ?>', ...)">
    <?php if($isRegistered): ?>
        <span class="tag-status tag-registered">✅ Kayıtlısın</span>
    <?php elseif($isClosed): ?>
        <span class="tag-status" style="background:#ffebee; color:#c62828;">🚫 Kayıtlar Kapalı</span>
    <?php else: ?>
        <span class="tag-status tag-open">Müsait</span>
    <?php endif; ?>
</div>
                    </div>
                </div>
            <?php endforeach; ?>
        <?php else: ?>
            <p style="text-align:center; width:100%; color:#666;">Henüz yayınlanmış bir etkinlik bulunmuyor.</p>
        <?php endif; ?>

      </div>
    </section>
  </main>

  <script>
    // --- MODAL YÖNETİMİ ---
    const eventModalBackdrop = document.getElementById('eventModalBackdrop');
    const eventModal = document.getElementById('eventModal');

    function openModal(id, title, img, info, isRegistered, qrToken) {
        document.getElementById('modalTitle').innerText = title;
        document.getElementById('modalImg').src = img;
        // Metin içindeki \n karakterlerini <br> ile değiştirerek alt alta yazdırıyoruz
        document.getElementById('modalInfo').innerHTML = info.replace(/\\n/g, '<br>');

        if (isRegistered) {
            // Kayıtlıysa İptal Butonunu ve QR Kodu Göster
            document.getElementById('modalRegisterForm').style.display = 'none';
            document.getElementById('modalUnregisterForm').style.display = 'block';
            document.getElementById('unregisterEventId').value = id;

            // QR Kod Oluşturucu API (Senin js/modules/events/checkin-qr.js sisteminle birebir aynı)
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=280x280&data=${encodeURIComponent(qrToken)}`;
            document.getElementById('modalQrImage').src = qrUrl;
            document.getElementById('modalQrArea').style.display = 'block';
        } else {
            // Kayıtlı Değilse Kayıt Butonunu Göster, QR Kodu Gizle
            document.getElementById('modalRegisterForm').style.display = 'block';
            document.getElementById('modalUnregisterForm').style.display = 'none';
            document.getElementById('registerEventId').value = id;
            document.getElementById('modalQrArea').style.display = 'none';
        }

        eventModalBackdrop.style.display = 'block';
        eventModal.style.display = 'block';
    }

    function closeModal() {
        eventModalBackdrop.style.display = 'none';
        eventModal.style.display = 'none';
    }

    eventModalBackdrop.addEventListener('click', closeModal);

    // --- PROFİL ÇEKMECESİ YÖNETİMİ ---
    const profileToggle = document.getElementById('profileToggle');
    const profileDrawer = document.getElementById('profileDrawer');
    const drawerBackdrop = document.getElementById('drawerBackdrop');

    function toggleMenu() {
        const isOpen = profileDrawer.classList.contains('open');
        if (isOpen) {
            profileDrawer.classList.remove('open');
            drawerBackdrop.classList.remove('active');
            setTimeout(() => { drawerBackdrop.style.display = 'none'; }, 300);
        } else {
            drawerBackdrop.style.display = 'block';
            setTimeout(() => {
                profileDrawer.classList.add('open');
                drawerBackdrop.classList.add('active');
            }, 10);
        }
    }

    profileToggle.addEventListener('click', toggleMenu);
    drawerBackdrop.addEventListener('click', toggleMenu);
  </script>
</body>
</html>