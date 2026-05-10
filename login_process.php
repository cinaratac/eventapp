<?php
session_start();
require 'db.php'; 

if(isset($_POST['email']) && isset($_POST['password'])) {
    
    $email = $_POST['email'];
    $password = $_POST['password'];

    $stmt = $conn->prepare("SELECT * FROM users WHERE email = ? AND password = ?");
    $stmt->bind_param("ss", $email, $password);
    $stmt->execute();
    $result = $stmt->get_result();

    if($result->num_rows > 0) {
        $user = $result->fetch_assoc();
        
        // Düzeltilen Kısım: dashboard.php'nin aradığı isimler
        $_SESSION['kullanici_id'] = $user['id'];
        $_SESSION['rol'] = $user['role'];

        if($user['role'] == 'student') {
            header("Location: dashboard.php");
        } else {
            header("Location: club-dashboard.php");
        }
        exit();
    } else {
        echo "<script>alert('Hatalı e-posta veya şifre girdiniz!'); window.history.back();</script>";
    }
}
?>