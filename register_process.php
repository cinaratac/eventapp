<?php
session_start();
require 'db.php'; 

if(isset($_POST['email']) && isset($_POST['password']) && isset($_POST['role'])) {
    
    $email = $_POST['email'];
    $password = $_POST['password']; 
    $role = $_POST['role'];

    // E-posta sistemde var mı kontrolü
    $check_stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
    $check_stmt->bind_param("s", $email);
    $check_stmt->execute();
    $check_result = $check_stmt->get_result();

    if($check_result->num_rows > 0) {
        echo "<script>alert('Bu e-posta adresi zaten kayıtlı!'); window.history.back();</script>";
        exit();
    }

    // Veritabanına yeni kullanıcıyı ekle
    $stmt = $conn->prepare("INSERT INTO users (email, password, role) VALUES (?, ?, ?)");
    $stmt->bind_param("sss", $email, $password, $role);
    
    if($stmt->execute()) {
        // Otomatik Giriş İşlemi: Yeni kullanıcının ID'sini al ve Session başlat
        $_SESSION['kullanici_id'] = $conn->insert_id;
        $_SESSION['rol'] = $role;

        // Panele Yönlendirme
        if($role == 'student') {
            header("Location: dashboard.php");
        } else {
            header("Location: club-dashboard.php");
        }
        exit();
    } else {
        echo "<script>alert('Kayıt işlemi başarısız oldu!'); window.history.back();</script>";
    }
}
?>