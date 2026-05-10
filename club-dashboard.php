<?php
session_start();
require_once 'db.php';

// Güvenlik: Giriş yapmamışsa veya rolü kulüp değilse index.php'ye at
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'club') {
    header("Location: index.php");
    exit;
}

$club_id = $_SESSION['kullanici_id'];
$mesaj = "";

// --- KAYIT DURDURMA / BAŞLATMA İŞLEMİ ---
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['toggle_status'])) {
    $event_id = (int)$_POST['event_id'];
    $current_status = $_POST['current_status'];
    $new_status = ($current_status === 'active') ? 'closed' : 'active';
    
    $stmt = $db->prepare("UPDATE events SET status = ? WHERE id = ? AND club_id = ?");
    $stmt->execute([$new_status, $event_id, $club_id]);
    $mesaj = "<div style='background:#4285f4; color:white; padding:10px; text-align:center;'>Etkinlik durumu güncellendi: " . ($new_status === 'active' ? 'Kayıtlar Açık' : 'Kayıtlar Durduruldu') . "</div>";
}

// --- EXCEL (CSV) İNDİRME İŞLEMİ ---
if (isset($_GET['download_excel']) && isset($_GET['event_id'])) {
    $event_id = (int)$_GET['event_id'];
    $check = $db->prepare("SELECT title FROM events WHERE id = ? AND club_id = ?");
    $check->execute([$event_id, $club_id]);
    $event = $check->fetch();
    
    if ($event) {
        $filename = "katilimci_listesi_" . $event_id . ".csv";
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename=' . $filename);
        $output = fopen('php://output', 'w');
        fputcsv($output, ['ID', 'Isim', 'Soyisim', 'Email', 'Telefon', 'Universite', 'Bolum']);
        
        $query = $db->prepare("
            SELECT u.id, sp.first_name, sp.last_name, u.email, sp.phone, sp.university, sp.department 
            FROM event_registrations er
            JOIN users u ON er.student_id = u.id
            LEFT JOIN student_profiles sp ON u.id = sp.user_id
            WHERE er.event_id = ?
        ");
        $query->execute([$event_id]);
        while ($row = $query->fetch(PDO::FETCH_ASSOC)) { fputcsv($output, $row); }
        fclose($output);
        exit;
    }
}

// Kulübe ait etkinlikleri çek
$sorgu = $db->prepare("SELECT * FROM events WHERE club_id = ? ORDER BY created_at DESC");
$sorgu->execute([$club_id]);
$etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kulup Paneli | EventApp</title>
  <link rel="stylesheet" href="css/club-dashboard.css?v=<?php echo time(); ?>">
  <style>
      /* Önceki eklediğimiz yönetim modalı stilleri */
      .drawer-backdrop.active { display: block !important; opacity: 1; z-index: 99; }
      .club-drawer.open { transform: translateX(0); }
      .event-card-php { background: white; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 15px rgba(0,0,0,0.1); cursor: pointer; transition: 0.3s; }
      .event-card-php:hover { transform: translateY(-5px); }
      .event-card-img { width: 100%; height: 160px; object-fit: cover; }
      .event-card-content { padding: 15px; }
      .status-tag { display: inline-block; padding: 4px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; margin-bottom: 8px; }
      .status-active { background: #e8f5e9; color: #2e7d32; }
      .status-closed { background: #ffebee; color: #c62828; }
      .modal-backdrop { display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.7); z-index:100; }
      .club-modal { display:none; position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); background:white; width:90%; max-width:650px; border-radius:15px; z-index:101; padding:25px; max-height:85vh; overflow-y:auto; }
      .student-list-table { width: 100%; border-collapse: collapse; margin-top: 15px; font-size: 14px; }
      .student-list-table th, .student-list-table td { border-bottom: 1px solid #eee; padding: 10px; text-align: left; }
      .action-buttons { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-top: 20px; }
      .btn-action { padding: 12px; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; color: white; text-align: center; text-decoration: none; font-size: 13px; }
      .btn-excel { background: #1d6f42; }
      .btn-qr { background: #4285f4; }
      .btn-stop { background: #f44336; }
      .btn-start { background: #4caf50; }
  </style>
</head>
<body>
  <div id="drawerBackdrop" class="drawer-backdrop" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5);"></div>

  <div id="modalBackdrop" class="modal-backdrop"></div>
  
  <div id="clubEventModal" class="club-modal">
      <button onclick="closeModal()" style="float:right; border:none; background:none; font-size:24px; cursor:pointer;">&times;</button>
      <h2 id="mTitle">Etkinlik Yönetimi</h2>
      <div class="action-buttons">
          <a id="mExcelLink" href="#" class="btn-action btn-excel">📊 Excel İndir</a>
          <button onclick="openQRReader()" class="btn-action btn-qr">🔍 QR Oku</button>
          <form id="mToggleForm" action="club-dashboard.php" method="POST">
              <input type="hidden" name="event_id" id="mEventId">
              <input type="hidden" name="current_status" id="mCurrentStatus">
              <button type="submit" name="toggle_status" id="mStatusBtn" class="btn-action btn-stop">Kayıtları Durdur</button>
          </form>
      </div>
      <h3 style="margin-top:25px;">Kayıtlı Öğrenciler</h3>
      <div id="studentListContainer"><p style="color:#888;">Yükleniyor...</p></div>
  </div>

  <header class="navbar">
    <div class="brand-area">
      <div class="logo">EventApp</div>
      <p class="welcome-line">Kulup Paneli</p>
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
    <?php if(!empty($mesaj)) echo $mesaj; ?>
    <section class="hero"><h1 class="animated-text wave-float">Kulubunun Etkinlikleri</h1></section>

    <section class="events-section">
      <div class="events-grid">
          <?php if(count($etkinlikler) > 0): ?>
              <?php foreach($etkinlikler as $etkinlik): 
                  $isClosed = ($etkinlik['status'] === 'closed');
              ?>
                  <div class="event-card-php" onclick="openClubModal(<?php echo $etkinlik['id']; ?>, '<?php echo addslashes($etkinlik['title']); ?>', '<?php echo $etkinlik['status']; ?>')">
                      <img src="<?php echo !empty($etkinlik['image_url']) ? $etkinlik['image_url'] : 'https://via.placeholder.com/400x200'; ?>" class="event-card-img">
                      <div class="event-card-content">
                          <span class="status-tag <?php echo $isClosed ? 'status-closed' : 'status-active'; ?>">
                              <?php echo $isClosed ? '🔴 Kayıtlar Kapalı' : '🟢 Kayıtlar Açık'; ?>
                          </span>
                          <h3><?php echo htmlspecialchars($etkinlik['title']); ?></h3>
                          <p>📅 <?php echo $etkinlik['deadline']; ?></p>
                      </div>
                  </div>
              <?php endforeach; ?>
          <?php else: ?>
              <p style="text-align:center; grid-column:1/-1;">Henüz etkinlik yok.</p>
          <?php endif; ?>
      </div>
    </section>
  </main>

  <script>
    // --- YAN MENÜ (DRAWER) KONTROLÜ ---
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

    // --- ETKİNLİK YÖNETİM MODALI ---
    function openClubModal(id, title, status) {
        document.getElementById('mTitle').innerText = title;
        document.getElementById('mEventId').value = id;
        document.getElementById('mCurrentStatus').value = status;
        document.getElementById('mExcelLink').href = "club-dashboard.php?download_excel=1&event_id=" + id;
        
        const btn = document.getElementById('mStatusBtn');
        if(status === 'active') {
            btn.innerText = "🛑 Kayıtları Durdur";
            btn.className = "btn-action btn-stop";
        } else {
            btn.innerText = "✅ Kayıtları Başlat";
            btn.className = "btn-action btn-start";
        }
        fetchStudentList(id);
        document.getElementById('modalBackdrop').style.display = 'block';
        document.getElementById('clubEventModal').style.display = 'block';
    }

    function fetchStudentList(eventId) {
        const container = document.getElementById('studentListContainer');
        container.innerHTML = "<p>Yükleniyor...</p>";
        fetch("get_students.php?event_id=" + eventId)
            .then(res => res.text())
            .then(data => { container.innerHTML = data; });
    }

    function closeModal() {
        document.getElementById('modalBackdrop').style.display = 'none';
        document.getElementById('clubEventModal').style.display = 'none';
    }
    document.getElementById('modalBackdrop').onclick = closeModal;

    function openQRReader() { alert("QR Okuyucu Kütüphanesi Entegre Edilmelidir."); }
  </script>
</body>
</html>