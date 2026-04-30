<?php
// MAMP için varsayılan veritabanı ayarları
$host = 'localhost';
$dbname = 'eventapp_db';
$kullanici = 'root'; // MAMP'ın varsayılan kullanıcı adı
$sifre = 'root';     // MAMP'ın varsayılan şifresi

try {
    // Veritabanı ile aramızdaki köprüyü (PDO) kuruyoruz
    $db = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $kullanici, $sifre);
    
    // Olası hataları gizlemek yerine bize göstermesini söylüyoruz
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    
    // Her şey yolundaysa ekrana bir mesaj yazdıralım (Test için)
    //echo "Harika! Veritabanına başarıyla bağlandık.";
    
} catch(PDOException $e) {
    // Eğer şifreyi yanlış yazarsak veya veritabanı yoksa program çökmesin, hatayı yakalasın
    die("Eyvah, bağlantı hatası: " . $e->getMessage());
}
?>