<?php
session_start();
require_once 'db.php';

// Güvenlik: Giriş yapmamışsa veya öğrenci değilse at
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'student') {
    header("Location: index.php");
    exit;
}

$student_id = $_SESSION['kullanici_id'];

// Tüm etkinlikleri çekiyoruz
$sorgu = $db->query("SELECT * FROM events ORDER BY created_at DESC");
$etkinlikler = $sorgu->fetchAll(PDO::FETCH_ASSOC);

// Öğrencinin zaten kayıt olduğu etkinliklerin ID'lerini alalım (Butonları güncellemek için)
$kayit_sorgu = $db->prepare("SELECT event_id FROM event_registrations WHERE student_id = ?");
$kayit_sorgu->execute([$student_id]);
$kayitli_id_listesi = $kayit_sorgu->fetchAll(PDO::FETCH_COLUMN);
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>Etkinlik Keşfet | EventApp</title>
  <link rel="stylesheet" href="css/dashboard.css?v=<?php echo time(); ?>">
  <style>
      .event-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 20px; padding: 20px; }
      .event-card { background: white; border-radius: 15px; overflow: hidden; box-shadow: 0 10px 20px rgba(0,0,0,0.05); transition: 0.3s; }
      .event-card:hover { transform: translateY(-5px); }
      .event-img { width: 100%; height: 180px; object-fit: cover; }
      .event-info { padding: 15px; }
      .join-btn { width: 100%; padding: 10px; border: none; border-radius: 8px; cursor: pointer; font-weight: bold; margin-top: 10px; }
      .btn-primary { background: #4285f4; color: white; }
      .btn-success { background: #34a853; color: white; cursor: default; }
  </style>
</head>
<body>
  <header class="navbar">
    <div class="logo">EventApp</div>
    <nav class="menu">
      <a href="student-dashboard.php">Kesfet</a>
      <a href="student-appointments.php">Randevularim</a>
      <a href="logout.php" style="color:red">Cikis Yap</a>
    </nav>
  </header>

  <main>
    <h1 style="text-align:center; margin-top:30px;">Yeni Etkinlikleri Kesfet</h1>
    
    <div class="event-grid">
      <?php foreach($etkinlikler as $etkinlik): ?>
        <div class="event-card">
          <img src="<?php echo $etkinlik['image_url']; ?>" class="event-img">
          <div class="event-info">
            <h3><?php echo htmlspecialchars($etkinlik['title']); ?></h3>
            <p>📅 <?php echo $etkinlik['deadline']; ?></p>
            <p>📍 <?php echo $etkinlik['target_sector']; ?></p>
            
            <?php if(in_array($etkinlik['id'], $kayitli_id_listesi)): ?>
                <button class="join-btn btn-success">✅ Kayit Olundu</button>
            <?php else: ?>
                <form action="join-event.php" method="POST">
                  <input type="hidden" name="event_id" value="<?php echo $etkinlik['id']; ?>">
                  <button type="submit" class="join-btn btn-primary">Etkinlige Kaydol</button>
                </form>
            <?php endif; ?>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </main>
</body>
</html>