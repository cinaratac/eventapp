<?php
session_start();
require_once 'db.php';

// Güvenlik: Kullanıcı giriş yapmamışsa veya öğrenci değilse at
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'student') {
    header("Location: index.php");
    exit;
}

$kullanici_id = $_SESSION['kullanici_id'];
$mesaj = "";

// Form gönderildiğinde çalışacak kısım
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $firstName = $_POST['firstName'];
    $lastName = $_POST['lastName'];
    $phone = $_POST['phone'];
    $city = $_POST['city'];
    $university = $_POST['university'];
    $district = $_POST['district'];
    $department = $_POST['department'];
    $classYear = $_POST['classYear'];

    try {
        // Bilgileri student_profiles tablosuna kaydet
        $sorgu = $db->prepare("INSERT INTO student_profiles (user_id, first_name, last_name, phone, city, district, university, department, class_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
        
        $sorgu->execute([$kullanici_id, $firstName, $lastName, $phone, $city, $district, $university, $department, $classYear]);
        
        // Kayıt başarılıysa artık öğrenci paneline gönder
        header("Location: dashboard.php");
        exit;
    } catch(PDOException $e) {
        $mesaj = "<div style='color:red; text-align:center; padding:10px;'>Kayıt sırasında hata oluştu: " . $e->getMessage() . "</div>";
    }
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Ogrenci Bilgi Formu | EventApp</title>
  <link rel="stylesheet" href="css/info.css">
</head>
<body>
  <div class="info-overlay">
    <div class="info-modal">
      <h1>Ogrenci Bilgilerini Tamamla</h1>
      <p class="subtitle">Etkinliklere kayit ve kulup katilimi icin bilgilerini bir kez tamamlaman yeterli.</p>
      
      <?php if(!empty($mesaj)) echo $mesaj; ?>

      <form action="info.php" method="POST" class="info-form">
        <label>Isim
          <input name="firstName" type="text" placeholder="Ornek: Ahmet" required>
        </label>

        <label>Soyisim
          <input name="lastName" type="text" placeholder="Ornek: Yilmaz" required>
        </label>

        <label>Telefon Numarasi
          <input name="phone" type="tel" placeholder="05XXXXXXXXX" required>
        </label>

        <label>Sehir
          <input name="city" type="text" placeholder="Ornek: Istanbul" required>
        </label>

        <label>Universite
          <input name="university" type="text" placeholder="Ornek: Bogazici Universitesi" required>
        </label>

        <label>Ilce
          <input name="district" type="text" placeholder="Ornek: Kadikoy" required>
        </label>

        <label>Bolum
          <input name="department" type="text" placeholder="Ornek: Bilgisayar Muhendisligi" required>
        </label>

        <label>Sinif
          <input name="classYear" type="text" placeholder="Ornek: 2. sinif" required>
        </label>

        <button type="submit">Bilgileri Kaydet</button>
      </form>

    </div>
  </div>
</body>
</html>
