<?php
session_start();
require_once 'db.php';

// Güvenlik: Sadece giriş yapmış Kulüpler bu sayfayı görebilir
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'club') {
    header("Location: index.php");
    exit;
}

$mesaj = "";

// Form gönderildiyse (Etkinlik Kaydetme İşlemi)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['olustur'])) {
    
    $club_id = $_SESSION['kullanici_id'];
    $title = trim($_POST['eventTitle']);
    $description = trim($_POST['eventDescription']);
    $purpose = trim($_POST['eventPurpose']);
    $fee_type = $_POST['eventFeeType'];
    $fee_amount = !empty($_POST['eventFeeAmount']) ? (int)$_POST['eventFeeAmount'] : 0;
    $quota = (int)$_POST['eventQuota'];
    $deadline = $_POST['eventDeadline'];
    $target_scope = $_POST['targetScope'];
    $target_sector = trim($_POST['targetSector']);
    $image_url = trim($_POST['eventImageUrl']);

    // Basit doğrulama
    if (empty($title) || empty($description) || empty($quota) || empty($deadline)) {
        $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; border-radius:5px; margin-bottom:15px;'>❌ Lütfen tüm zorunlu alanları doldurun.</div>";
    } else {
        try {
            $sorgu = $db->prepare("INSERT INTO events 
                (club_id, title, description, purpose, fee_type, fee_amount, quota, deadline, target_scope, target_sector, image_url) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                
            $sorgu->execute([
                $club_id, $title, $description, $purpose, $fee_type, $fee_amount, $quota, $deadline, $target_scope, $target_sector, $image_url
            ]);

            $mesaj = "<div style='background-color:#4CAF50; color:white; padding:10px; border-radius:5px; margin-bottom:15px;'>🎉 Etkinlik başarıyla oluşturuldu ve yayınlandı!</div>";
        } catch(PDOException $e) {
            $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; border-radius:5px; margin-bottom:15px;'>❌ Hata oluştu: " . $e->getMessage() . "</div>";
        }
    }
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Yeni Etkinlik | EventApp</title>
  <link rel="stylesheet" href="css/club-create-event.css">
  <style>
      /* Ücret alanı için gizleme/gösterme stili */
      .hidden { display: none !important; }
  </style>
</head>
<body>
  <header class="event-navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p class="identity-line">Kulüp ID: <?php echo $_SESSION['kullanici_id']; ?> | Etkinlik Paneli</p>
    </div>
    <div style="display:flex; gap:10px; align-items:center;">
        <a href="club-dashboard.php" class="back-link">Panele Don</a>
        <a href="logout.php" class="back-link" style="background-color: #f44336; color:white; border:none;">Cikis Yap</a>
    </div>
  </header>

  <main class="event-main">
    <section class="event-card">
      <h1>Yeni Etkinlik Olustur</h1>
      <p class="subtitle">Etkinlik bilgilerini doldur, hemen yayinlayalim.</p>

      <?php if(!empty($mesaj)) echo $mesaj; ?>

      <form action="club-create-event.php" method="POST" class="event-form">
        <label>Etkinlik Adi
          <input name="eventTitle" type="text" placeholder="Ornek: AI Kariyer Bulusmasi" required>
        </label>

        <label class="span-2">Aciklama
          <textarea name="eventDescription" rows="3" placeholder="Etkinlikte neler var?" required></textarea>
        </label>

        <label class="span-2">Amac
          <textarea name="eventPurpose" rows="3" placeholder="Bu etkinligin temel hedefi nedir?" required></textarea>
        </label>

        <label>Ucret Bilgisi
          <select id="eventFeeType" name="eventFeeType" required>
            <option value="free">Ucretsiz</option>
            <option value="paid">Ucretli</option>
          </select>
          <input id="eventFeeAmount" name="eventFeeAmount" type="number" min="1" step="1" placeholder="Ucret tutari (TL)" class="hidden">
        </label>

        <label>Kota
          <input name="eventQuota" type="number" min="1" step="1" placeholder="Ornek: 120" required>
        </label>

        <label>Son Basvuru Tarihi
          <input name="eventDeadline" type="date" required>
        </label>

        <label class="span-2">Etkinlik Gorseli (URL)
          <input name="eventImageUrl" id="eventImageUrl" type="url" placeholder="https://unsplash.com/foto.jpg">
        </label>

        <label>Hedef Kitle
          <select name="targetScope" required>
            <option value="public">Herkese Acik</option>
            <option value="university">Universiteye Ozel</option>
            <option value="department">Bolum + Universiteye Ozel</option>
          </select>
        </label>

        <label>Hedef Sektor / Alan
          <input name="targetSector" type="text" placeholder="Ornek: Yazilim, Girisimcilik" required>
        </label>

        <button name="olustur" type="submit" class="save-button" style="margin-top:20px;">Etkinligi Olustur</button>
      </form>
    </section>
  </main>

  <script>
    // Ücretli seçildiğinde tutar alanını gösteren basit bir script
    const feeSelect = document.getElementById('eventFeeType');
    const feeInput = document.getElementById('eventFeeAmount');

    feeSelect.addEventListener('change', function() {
        if(this.value === 'paid') {
            feeInput.classList.remove('hidden');
            feeInput.required = true;
        } else {
            feeInput.classList.add('hidden');
            feeInput.required = false;
            feeInput.value = '';
        }
    });
  </script>
</body>
</html>