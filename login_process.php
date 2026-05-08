<?php
session_start();
// db.php dosyasını çağırıyoruz
require 'db.php'; 

// Formdan veriler gelmiş mi kontrol et
if(isset($_POST['email']) && isset($_POST['password'])) {
    
    $email = $_POST['email'];
    $password = $_POST['password'];

    // Veritabanında kullanıcıyı ara (db.php içindeki bağlantı değişkeninin $conn olduğunu varsayarak)
    $stmt = $conn->prepare("SELECT * FROM users WHERE email = ? AND password = ?");
    $stmt->bind_param("ss", $email, $password);
    $stmt->execute();
    $result = $stmt->get_result();

    // Kullanıcı eşleşirse
    if($result->num_rows > 0) {
        $user = $result->fetch_assoc();
        
        // Oturum bilgilerini kaydet
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['role'] = $user['role'];

        // Öğrenci veya kulüp paneline yönlendir
        if($user['role'] == 'student') {
            header("Location: dashboard.html");
        } else {
            header("Location: club-dashboard.html");
        }
        exit();
    } else {
        // Hatalı giriş
        echo "<script>alert('Hatalı e-posta veya şifre girdiniz!'); window.location.href='login.html';</script>";
    }
}
?>