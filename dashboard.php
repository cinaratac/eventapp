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
    try {
        $sorgu = $db->prepare("INSERT INTO event_registrations (student_id, event_id) VALUES (?, ?)");
        $sorgu->execute([$student_id, $event_id]);
        $mesaj = "<div style='background-color:#4CAF50; color:white; padding:10px; text-align:center;'>✅ Etkinliğe başarıyla kaydoldunuz! Artık Randevularım panelinde görebilirsiniz.</div>";
    } catch(PDOException $e) {
        $mesaj = "<div style='background-color:#ff9800; color:white; padding:10px; text-align:center;'>⚠️ Zaten bu etkinliğe kayıtlısınız.</div>";
    }
}

// Tüm etkinlikleri veritabanından çek
$sorgu = $db->query("SELECT * FROM events ORDER BY created_at DESC");
$etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);

// Öğrencinin halihazırda kayıtlı olduğu etkinlik ID'lerini al (Butonu "Kayıtlısın" yapmak için)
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
      
      /* PHP Kart Tasarımı */
      .event-card-php { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); transition: transform 0.3s; display: flex; flex-direction: column;}
      .event-card-php:hover { transform: translateY(-5px); }
      .event-card-img { width: 100%; height: 180px; object-fit: cover; }
      .event-card-content { padding: 15px; display: flex; flex-direction: column; flex-grow: 1;}
      .event-card-content h3 { margin: 0 0 10px 0; color: #333; font-size: 18px;}
      .event-card-content p { font-size: 13px; color: #666; margin: 4px 0; }
      .btn-register { margin-top: auto; padding: 10px; background: #4285f4; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: bold; width: 100%; transition: 0.2s;}
      .btn-register:hover { background: #3367d6; }
      .btn-success { margin-top: auto; padding: 10px; background: #34a853; color: white; border: none; border-radius: 6px; font-weight: bold; width: 100%; cursor: default;}
  </style>
</head>
<body>
  <div id="drawerBackdrop" class="drawer-backdrop" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5);"></div>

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
            <?php foreach($etkinlikler as $etkinlik): ?>
                <div class="event-card-php">
                    <img src="<?php echo !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200?text=Etkinlik'; ?>" class="event-card-img" alt="Etkinlik">
                    <div class="event-card-content">
                        <h3><?php echo htmlspecialchars($etkinlik['title']); ?></h3>
                        <p>📅 <b>Son Başvuru:</b> <?php echo $etkinlik['deadline']; ?></p>
                        <p>📍 <b>Alan:</b> <?php echo htmlspecialchars($etkinlik['target_sector']); ?></p>
                        <p>💰 <b>Ücret:</b> <?php echo ($etkinlik['fee_type'] == 'free') ? 'Ücretsiz' : $etkinlik['fee_amount'] . ' TL'; ?></p>
                        <br>
                        
                        <?php if(in_array($etkinlik['id'], $kayitli_id_listesi)): ?>
                            <button class="btn-success">✅ Kayıt Olundu</button>
                        <?php else: ?>
                            <form action="dashboard.php" method="POST" style="margin-top:auto;">
                                <input type="hidden" name="event_id" value="<?php echo $etkinlik['id']; ?>">
                                <button type="submit" name="kayit_ol" class="btn-register">Etkinliğe Kaydol</button>
                            </form>
                        <?php endif; ?>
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
    // Profil menüsünü açma/kapatma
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