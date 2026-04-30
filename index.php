<?php
// Oturumu başlatıyoruz (Giriş yapan kullanıcıyı hatırlamak için)
session_start();

// Veritabanı bağlantımızı (db.php) sayfamıza dahil ediyoruz
require_once 'db.php';

// Form "giris_yap" butonuyla gönderilmiş mi kontrol ediyoruz
if (isset($_POST['giris_yap'])) {
    
    // Formdan gelen e-posta ve şifre bilgilerini alıyoruz
    $email = $_POST['email'];
    $password = $_POST['password'];
    
    // Veritabanında (users tablosunda) bu e-postaya sahip bir kullanıcı var mı diye bakıyoruz
    $sorgu = $db->prepare("SELECT * FROM users WHERE email = :email");
    $sorgu->execute(['email' => $email]);
    $kullanici = $sorgu->fetch(PDO::FETCH_ASSOC);
    
    // Kullanıcı varsa ve şifresi doğruysa
    // Not: Gerçek projelerde şifreler "password_verify()" fonksiyonu ile hashlenmiş şekilde kontrol edilir.
    // Şimdilik test için düz metin (plain text) olarak kontrol ediyoruz.
    if ($kullanici && $kullanici['password'] == $password) {
        
        // Giriş başarılı! Kullanıcı bilgilerini oturuma kaydediyoruz
        $_SESSION['kullanici_id'] = $kullanici['id'];
        $_SESSION['rol'] = $kullanici['role'];
        
        // Rolüne göre ilgili sayfaya yönlendiriyoruz
        if ($kullanici['role'] == 'student') {
            header("Location: student-appointments.html"); // Öğrenci sayfasına git
            exit;
        } else if ($kullanici['role'] == 'club') {
            header("Location: club-dashboard.html"); // Kulüp sayfasına git
            exit;
        }
    } else {
        // E-posta veya şifre yanlışsa ekrana uyarı veriyoruz
        echo "<script>alert('E-posta veya şifre yanlış!');</script>";
    }
}
?>
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>EventApp</title>
  <link rel="stylesheet" href="css/style.css">
</head>
<body data-i18n-page-title="page.index.title">
  <header class="navbar">
    <div class="logo">EventApp</div>
    <nav class="menu">
      <div class="language-switch">
        <button
          id="languageToggle"
          class="language-toggle"
          type="button"
          aria-haspopup="listbox"
          aria-expanded="false"
          data-i18n-aria-label="nav.languageMenuAria"
        >
          <svg class="language-globe" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0c2.5 2.7 4 6.2 4.2 10-.2 3.8-1.7 7.3-4.2 10m0-20C9.5 4.7 8 8.2 7.8 12c.2 3.8 1.7 7.3 4.2 10m-9-10h18M4.8 7h14.4M4.8 17h14.4"></path>
          </svg>
          <span id="languageCurrentLabel" class="language-current">TR</span>
        </button>
        <div
          id="languageDropdown"
          class="language-dropdown"
          role="listbox"
          aria-label="Language list"
          data-i18n-aria-label="nav.languageListAria"
        >
          <button class="language-option" type="button" role="option" data-language="tr" data-i18n="language.tr">Turkce</button>
          <button class="language-option" type="button" role="option" data-language="en" data-i18n="language.en">English</button>
        </div>
      </div>
      <a href="#" data-i18n="nav.home">Ana Sayfa</a>
      <button class="login-btn" id="openLogin" type="button" data-i18n="nav.login">Giris Yap</button>
    </nav>
  </header>

  <section class="hero">
    <h1 data-i18n="hero.title">Yeni Etkinlikleri Kesfet</h1>
    <p data-i18n="hero.subtitle">Sehrindeki teknoloji, startup ve sosyal etkinlikleri tek yerde yakala.</p>
    <button class="hero-btn" id="openLogin2" type="button" data-i18n="hero.cta">Giris Yap</button>
  </section>

  <section class="features">
    <div class="feature-card">
      <h3 data-i18n="features.discover.title">Etkinlikleri Kesfet</h3>
      <p data-i18n="features.discover.desc">Sehrindeki ogrenci etkinliklerini tek platformda bul.</p>
    </div>
    <div class="feature-card">
      <h3 data-i18n="features.easyRegister.title">Kolay Kayit</h3>
      <p data-i18n="features.easyRegister.desc">Tek tikla kulup etkinliklerine kaydol.</p>
    </div>
    <div class="feature-card">
      <h3 data-i18n="features.community.title">Topluluk</h3>
      <p data-i18n="features.community.desc">Yeni insanlarla tanis, networkunu guclendir.</p>
    </div>
  </section>

  <section class="how">
    <h2 data-i18n="how.title">Nasil Calisir?</h2>
    <div class="steps">
      <div class="step"><div class="circle">1</div><p data-i18n="how.step1">Hesap olustur</p></div>
      <div class="step"><div class="circle">2</div><p data-i18n="how.step2">Etkinlikleri kesfet</p></div>
      <div class="step"><div class="circle">3</div><p data-i18n="how.step3">Kayit ol ve katil</p></div>
    </div>
  </section>

  <section class="club-section">
    <h2 data-i18n="clubs.title">Kulupler Icin</h2>
    <div class="club-steps">
      <div class="club-card"><div class="crystal">1</div><p data-i18n="clubs.step1">Hesap Olustur</p></div>
      <div class="club-card"><div class="crystal">2</div><p data-i18n="clubs.step2">Bilgilerini Yukle</p></div>
      <div class="club-card"><div class="crystal">3</div><p data-i18n="clubs.step3">Onay Surecini Bekle</p></div>
      <div class="club-card"><div class="crystal">4</div><p data-i18n="clubs.step4">Etkinlik Yayinla</p></div>
    </div>
  </section>

  <section class="cta">
    <h2 data-i18n="cta.title">Hemen Basla</h2>
    <p data-i18n="cta.subtitle">Yeni etkinlikleri kacirma.</p>
    <button class="cta-btn" id="openLogin3" type="button" data-i18n="cta.button">Giris Yap</button>
  </section>

  <div class="login-modal" id="loginModal" aria-hidden="true">
    <div class="login-box">
      <button class="close-login" id="closeLogin" type="button" aria-label="Kapat" data-i18n-aria-label="common.close">&times;</button>
      <h2 data-i18n="auth.modal.title">Giris Yap</h2>
      <p class="login-desc" data-i18n="auth.modal.desc">E-posta ve sifre ile giris yapabilir veya hesap olusturabilirsin.</p>

      <form class="email-auth-form" id="emailAuthForm" action="index.php" method="POST">
        <input
          id="emailAuthInput"
          name="email"
          type="email"
          autocomplete="email"
          required
          data-i18n-placeholder="auth.emailPlaceholder"
          placeholder="E-posta adresi"
        >
        <input
          id="passwordAuthInput"
          name="password"
          type="password"
          autocomplete="current-password"
          required
          minlength="6"
          data-i18n-placeholder="auth.passwordPlaceholder"
          placeholder="Sifre"
        >
        <button class="email-login" name="giris_yap" id="emailLoginButton" type="submit" data-i18n="auth.emailLogin">Giris Yap</button>
      </form>
      <button class="email-register" id="emailRegisterButton" type="button" data-i18n="auth.emailRegister">Hesap Olustur</button>

      <div class="role-picker" id="rolePicker">
        <button class="role-option" type="button" data-role="student" aria-pressed="false" data-i18n="auth.role.student">Ogrenciyim</button>
        <button class="role-option" type="button" data-role="club" aria-pressed="false" data-i18n="auth.role.club">Kulubuz</button>
      </div>

      <p class="role-hint" id="roleHint" data-i18n="auth.roleHint.default">Devam etmek icin rol sec.</p>

      <p class="auth-divider" data-i18n="auth.dividerOr">veya</p>
      <button class="google-login" id="googleLogin" type="button" data-i18n="auth.googleContinue">Google ile devam et</button>
      <p class="auth-feedback" id="authFeedback" hidden></p>
    </div>
  </div>

  <footer class="footer">
    <p data-i18n="footer.copyright">&copy; 2026 EventApp</p>
  </footer>

  <script type="module" src="js/modules/i18n/boot.js"></script>
  
</body>
</html>

