<?php
$host = 'localhost';
$port = '8889'; // MAMP için varsayılan MySQL portu
$dbname = 'eventapp_db';
$kullanici = 'root';
$sifre = 'root';

try {
    // Port bilgisini host kısmına ekledik
    $db = new PDO("mysql:host=$host;port=$port;dbname=$dbname;charset=utf8mb4", $kullanici, $sifre);
    $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch(PDOException $e) {
    die("Bağlantı hatası: " . $e->getMessage());
}
?>