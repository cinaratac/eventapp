<?php
session_start();
require_once 'db.php';

// Güvenlik: Giriş yapmamışsa veya rolü kulüp değilse index.php'ye at
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'club') {
    header("Location: index.php");
    exit;
}

$club_id = $_SESSION['kullanici_id'];

// Veritabanından bu kulübe ait etkinlikleri çekiyoruz
try {
    $sorgu = $db->prepare("SELECT * FROM events WHERE club_id = ? ORDER BY created_at DESC");
    $sorgu->execute([$club_id]);
    $etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);
} catch(PDOException $e) {
    die("Etkinlikler çekilirken hata oluştu: " . $e->getMessage());
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kulup Paneli | EventApp</title>
  <link rel="stylesheet" href="css/club-dashboard.css?v=<?php echo time(); ?>">
  <style>
      .drawer-backdrop.active { display: block !important; opacity: 1; z-index: 99; }
      .club-drawer.open { transform: translateX(0); }
      /* Kartların güzel görünmesi için küçük bir dokunuş */
      .event-card-php {
          background: white;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 4px 15px rgba(0,0,0,0.1);
          transition: transform 0.3s;
      }
      .event-card-php:hover { transform: translateY(-5px); }
      .event-card-img { width: 100%; height: 180px; object-fit: cover; }
      .event-card-content { padding: 15px; }
      .event-card-content h3 { margin: 0 0 10px 0; color: #333; }
      .event-card-content p { font-size: 14px; color: #666; margin: 5px 0; }
      .tag { display: inline-block; background: #e3f2fd; color: #1976d2; padding: 4px 8px; border-radius: 4px; font-size: 12px; margin-top: 10px; }
  </style>
</head>
<body>
  <div id="drawerBackdrop" class="drawer-backdrop" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5);"></div>

  <header class="navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p id="welcomeText" class="welcome-line">Kulup Paneli | Hoş Geldiniz</p>
    </div>

    <button id="profileToggle" class="profile-toggle" type="button">
      <svg viewBox="0 0 24 24" style="width:24px; height:24px; fill:currentColor;">
        <path d="M12 12c2.76 0 5-2.24 5-5s-2.24-5-5-5-5 2.24-5 5 2.24 5 5 5zm0 2c-3.33 0-10 1.67-10 5v3h20v-3c0-3.33-6.67-5-10-5z"></path>
      </svg>
    </button>
  </header>

  <aside id="clubDrawer" class="club-drawer" aria-hidden="true">
    <h3>Kulup Menusu</h3>
    <a href="index.php" class="drawer-link">Ana Sayfa</a>
    <a href="club-create-event.php" class="drawer-link">Yeni Etkinlik</a>
    <a href="logout.php" class="logout-button" style="text-decoration:none; display:block; text-align:center;">Cikis Yap</a>
  </aside>

  <main>
    <section class="hero">
      <h1 class="animated-text wave-float">Kulubunun Etkinlikleri</h1>
      <p class="animated-text wave-float delay">Olusturdugun etkinlikleri buradan gozlemleyebilirsin.</p>
    </section>

    <section class="events-section">
      <div id="clubEventsGrid" class="events-grid">
          
          <?php if(count($etkinlikler) > 0): ?>
              <?php foreach($etkinlikler as $etkinlik): ?>
                  <div class="event-card-php">
                      <img src="<?php echo !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200?text=Etkinlik+Gorseli'; ?>" class="event-card-img" alt="Etkinlik">
                      <div class="event-card-content">
                          <h3><?php echo htmlspecialchars($etkinlik['title']); ?></h3>
                          <p>📅 <b>Tarih:</b> <?php echo $etkinlik['deadline']; ?></p>
                          <p>👥 <b>Kota:</b> <?php echo $etkinlik['quota']; ?> Kişi</p>
                          <p>💰 <b>Ücret:</b> <?php echo ($etkinlik['fee_type'] == 'free') ? 'Ücretsiz' : $etkinlik['fee_amount'] . ' TL'; ?></p>
                          <span class="tag"><?php echo strtoupper($etkinlik['target_scope']); ?></span>
                      </div>
                  </div>
              <?php endforeach; ?>
          <?php else: ?>
              <div style="text-align: center; color: #666; padding: 40px; grid-column: 1 / -1;">
                  Henüz yayınlanmış bir etkinliğiniz yok. <br><br>
                  <a href="club-create-event.php" style="background:#4CAF50; color:white; padding:10px 20px; border-radius:5px; text-decoration:none; display:inline-block; margin-top:10px;">İlk Etkinliğini Oluştur</a>
              </div>
          <?php endif; ?>

      </div>
    </section>
  </main>

  <script>
    const profileToggle = document.getElementById('profileToggle');
    const clubDrawer = document.getElementById('clubDrawer');
    const drawerBackdrop = document.getElementById('drawerBackdrop');

    function toggleMenu() {
        const isOpen = clubDrawer.classList.contains('open');
        if (isOpen) {
            clubDrawer.classList.remove('open');
            drawerBackdrop.classList.remove('active');
            setTimeout(() => { drawerBackdrop.style.display = 'none'; }, 300);
        } else {
            drawerBackdrop.style.display = 'block';
            setTimeout(() => {
                clubDrawer.classList.add('open');
                drawerBackdrop.classList.add('active');
            }, 10);
        }
    }

    profileToggle.addEventListener('click', toggleMenu);
    drawerBackdrop.addEventListener('click', toggleMenu);
  </script>
</body>
</html>