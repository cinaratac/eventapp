<?php
session_start();
require_once 'db.php';

// Güvenlik: Sadece giriş yapmış kulüpler girebilir
if (!isset($_SESSION['kullanici_id']) || $_SESSION['rol'] !== 'club') {
    header("Location: index.php");
    exit;
}

$kullanici_id = $_SESSION['kullanici_id'];
$mesaj = "";

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Formdan gelen verileri alıyoruz
    $firstName = trim($_POST['firstName']);
    $lastName = trim($_POST['lastName']);
    $phone = trim($_POST['phone']);
    $city = trim($_POST['city']);
    $university = trim($_POST['university']);
    $clubName = trim($_POST['clubName']);
    $clubField = trim($_POST['clubField']);
    $clubPurpose = trim($_POST['clubPurpose']);
    $clubContents = trim($_POST['clubContents']);

    try {
        // club_profiles tablosuna verileri ekle
        $sorgu = $db->prepare("INSERT INTO club_profiles 
            (user_id, first_name, last_name, phone, city, university, club_name, club_field, club_purpose, club_contents) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        
        $sorgu->execute([
            $kullanici_id, $firstName, $lastName, $phone, $city, 
            $university, $clubName, $clubField, $clubPurpose, $clubContents
        ]);
        
        // Başarılıysa doğrudan kulüp paneline yönlendir
        header("Location: club-dashboard.php");
        exit;
    } catch(PDOException $e) {
        $mesaj = "<div style='color:#f44336; background:#ffebee; padding:10px; border-radius:5px; text-align:center; margin-bottom:15px;'>Kayıt Hatası: " . $e->getMessage() . "</div>";
    }
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Kulup Bilgi Formu | EventApp</title>
  <link rel="stylesheet" href="css/club-info.css">
</head>
<body data-i18n-page-title="page.clubInfo.title">
  <div class="club-info-overlay">
    <div class="club-info-modal">
      <h1 data-i18n="clubInfo.title">Kulup Bilgilerini Tamamla</h1>
      <p class="subtitle" data-i18n="clubInfo.subtitle">Ilk kurulum icin kulup yoneticisi bilgilerini doldur.</p>

      <?php if(!empty($mesaj)) echo $mesaj; ?>

      <form action="club_info.php" method="POST" class="club-info-form">
        
        <label data-i18n="form.founderFirstName">Kurucu Isim
          <input name="firstName" type="text" placeholder="Ornek: Ahmet" required>
        </label>

        <label data-i18n="form.founderLastName">Kurucu Soyisim
          <input name="lastName" type="text" placeholder="Ornek: Yilmaz" required>
        </label>

        <label data-i18n="form.phone">Telefon Numarasi
          <input name="phone" type="tel" placeholder="05XXXXXXXXX" required>
        </label>

        <label data-i18n="form.city">Sehir
          <input name="city" type="text" placeholder="81 ilden sehir secin" required>
        </label>

        <label data-i18n="form.university">Universite
          <input name="university" type="text" placeholder="Once sehir secin" required>
        </label>

        <label data-i18n="form.clubName">Kulup Ismi
          <input name="clubName" type="text" placeholder="Ornek: Yazilim ve Girisimcilik Kulubu" required>
        </label>

        <label data-i18n="form.clubField">Kulup Alani
          <input name="clubField" type="text" placeholder="Temel fakulte alanindan secin" required>
        </label>

        <label data-i18n="form.clubPurpose">Kulup Amaci
          <textarea name="clubPurpose" rows="3" placeholder="Kulubun temel amacini yazin" required></textarea>
        </label>

        <label data-i18n="form.clubContents">Kulup Icerikleri
          <textarea name="clubContents" rows="3" placeholder="Etkinlik, atolyeler, projeler vb." required></textarea>
        </label>

        <button type="submit" data-i18n="clubInfo.save">Kulup Bilgilerini Kaydet</button>
      </form>

    </div>
  </div>
</body>
</html>