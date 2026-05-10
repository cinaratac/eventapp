<?php
session_start();
require_once 'db.php';

$mesaj = ""; 

// --- KAYIT OLMA İŞLEMİ ---
if (isset($_POST['kayit_ol'])) {
    $email = trim($_POST['email']);
    $password = $_POST['password'];
    $role = isset($_POST['role']) ? $_POST['role'] : 'student'; 
    
    $hashed_password = password_hash($password, PASSWORD_DEFAULT);
    
    try {
        $sorgu = $db->prepare("INSERT INTO users (email, password, role) VALUES (:email, :password, :role)");
        $sorgu->execute([
            'email' => $email,
            'password' => $hashed_password,
            'role' => $role
        ]);
        
        // 1. KAYIT BAŞARILI, OTOMATİK OTURUM AÇ: (PDO kullanarak ID'yi alıyoruz)
        $_SESSION['kullanici_id'] = $db->lastInsertId();
        $_SESSION['rol'] = $role;
        
       
        if ($role == 'student') {
            header("Location: info.php");
            exit;
        } else {
            header("Location: club_info.php");
            exit;
        }

    }catch(PDOException $e) {
        if ($e->getCode() == 23000) {
            $mesaj = "<div style='background-color:#ff9800; color:white; padding:10px; text-align:center; border-radius:8px; margin-bottom:15px; font-size:14px;'>⚠️ Bu e-posta adresi zaten kullanımda!</div>";
        } else {
            $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; text-align:center; border-radius:8px; margin-bottom:15px; font-size:14px;'>❌ KAYIT HATASI: " . $e->getMessage() . "</div>";
        }
    }
}

// --- GİRİŞ YAPMA İŞLEMİ ---
if (isset($_POST['giris_yap'])) {
    $email = trim($_POST['email']);
    $password = $_POST['password'];
    
    $sorgu = $db->prepare("SELECT * FROM users WHERE email = :email");
    $sorgu->execute(['email' => $email]);
    $kullanici = $sorgu->fetch(PDO::FETCH_ASSOC);
    
    if ($kullanici && (password_verify($password, $kullanici['password']) || $kullanici['password'] == $password)) {
        $_SESSION['kullanici_id'] = $kullanici['id'];
        $_SESSION['rol'] = $kullanici['role'];
        
        if ($kullanici['role'] == 'student') {
            header("Location: dashboard.php");
            exit;
        } else {
            header("Location: club-dashboard.php");
            exit;
        }
    } else {
        $mesaj = "<div style='background-color:#f44336; color:white; padding:10px; text-align:center; border-radius:8px; margin-bottom:15px; font-size:14px;'>❌ E-posta veya şifre yanlış!</div>";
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
<body>
  <header class="navbar">
    <div class="logo">EventApp</div>
    <nav class="menu">
      <div class="language-switch">
        <button id="languageToggle" class="language-toggle" type="button" aria-expanded="false">
          <svg class="language-globe" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0c2.5 2.7 4 6.2 4.2 10-.2 3.8-1.7 7.3-4.2 10m0-20C9.5 4.7 8 8.2 7.8 12c.2 3.8 1.7 7.3 4.2 10m-9-10h18M4.8 7h14.4M4.8 17h14.4"></path>
          </svg>
          <span class="language-current">TR</span>
        </button>
      </div>
      
      <a href="index.php">Ana Sayfa</a>

      <?php if(isset($_SESSION['kullanici_id'])): ?>
          <?php $panelLink = ($_SESSION['rol'] == 'student') ? 'student-appointments.php' : 'club-dashboard.php'; ?>
          <a href="<?php echo $panelLink; ?>" class="login-btn" style="text-decoration:none; display:inline-block; text-align:center;">Panele Git</a>
          <a href="logout.php" class="login-btn" style="background-color:#f44336; color:white; border-color:#f44336; text-decoration:none; margin-left:10px; display:inline-block; text-align:center;">Cikis Yap</a>
      <?php else: ?>
          <button class="login-btn" id="openLogin" type="button">Giris Yap</button>
      <?php endif; ?>
    </nav>
  </header>

  <section class="hero">
    <h1>Yeni Etkinlikleri Kesfet</h1>
    <p>Sehrindeki teknoloji, startup ve sosyal etkinlikleri tek yerde yakala.</p>
    
    <?php if(isset($_SESSION['kullanici_id'])): ?>
        <a href="<?php echo $panelLink; ?>" class="hero-btn" style="text-decoration:none; display:inline-block;">Paneline Don</a>
    <?php else: ?>
        <button class="hero-btn" id="openLogin2" type="button">Giris Yap</button>
    <?php endif; ?>
  </section>

  <section class="features">
    <div class="feature-card">
      <h3>Etkinlikleri Kesfet</h3>
      <p>Sehrindeki ogrenci etkinliklerini tek platformda bul.</p>
    </div>
    <div class="feature-card">
      <h3>Kolay Kayit</h3>
      <p>Tek tikla kulup etkinliklerine kaydol.</p>
    </div>
    <div class="feature-card">
      <h3>Topluluk</h3>
      <p>Yeni insanlarla tanis, networkunu guclendir.</p>
    </div>
  </section>

  <section class="how">
    <h2>Nasil Calisir?</h2>
    <div class="steps">
      <div class="step"><div class="circle">1</div><p>Hesap olustur</p></div>
      <div class="step"><div class="circle">2</div><p>Etkinlikleri kesfet</p></div>
      <div class="step"><div class="circle">3</div><p>Kayit ol ve katil</p></div>
    </div>
  </section>

  <section class="club-section">
    <h2>Kulupler Icin</h2>
    <div class="club-steps">
      <div class="club-card"><div class="crystal">1</div><p>Hesap Olustur</p></div>
      <div class="club-card"><div class="crystal">2</div><p>Bilgilerini Yukle</p></div>
      <div class="club-card"><div class="crystal">3</div><p>Onay Surecini Bekle</p></div>
      <div class="club-card"><div class="crystal">4</div><p>Etkinlik Yayinla</p></div>
    </div>
  </section>

  <section class="cta">
    <h2>Hemen Basla</h2>
    <p>Yeni etkinlikleri kacirma.</p>
    
    <?php if(isset($_SESSION['kullanici_id'])): ?>
        <a href="<?php echo $panelLink; ?>" class="cta-btn" style="text-decoration:none; display:inline-block;">Paneline Don</a>
    <?php else: ?>
        <button class="cta-btn" id="openLogin3" type="button">Giris Yap</button>
    <?php endif; ?>
  </section>

  <div class="login-modal" id="loginModal" aria-hidden="true" style="display: none;">
    <div class="login-box">
      <button class="close-login" id="closeLogin" type="button" aria-label="Kapat">&times;</button>
      <h2>Giris Yap</h2>
      <p class="login-desc">E-posta ve sifre ile giris yapabilir veya hesap olusturabilirsin.</p>

      <?php if(!empty($mesaj)) echo $mesaj; ?>

      <form class="email-auth-form" id="phpAuthForm" action="index.php" method="POST">
        <input name="email" type="email" autocomplete="email" required placeholder="E-posta adresi">
        <input name="password" type="password" autocomplete="current-password" required minlength="6" placeholder="Sifre">
        
        <input type="hidden" name="role" id="selectedRoleInput" value="student">

        <button class="email-login" name="giris_yap" type="submit">Giris Yap</button>
        <button class="email-register" name="kayit_ol" type="submit" style="margin-top: 10px; width: 100%;">Hesap Olustur</button>
      </form>

      <div class="role-picker" id="rolePicker">
        <button class="role-option active" type="button" data-role="student" aria-pressed="true">Ogrenciyim</button>
        <button class="role-option" type="button" data-role="club" aria-pressed="false">Kulubuz</button>
      </div>

      <p class="role-hint" id="roleHint" style="margin-top: 10px; text-align: center; font-size: 14px; color: #666;">Ogrenci olarak devam edilecek.</p>
      
    </div>
  </div>

  <footer class="footer">
    <p>&copy; 2026 EventApp</p>
  </footer>

  <script>
    const loginModal = document.getElementById("loginModal");
    const close = document.getElementById("closeLogin");
    
    // Sayfadaki 3 farklı "Giriş Yap" butonunu da yakalıyoruz
    const openBtns = [
        document.getElementById("openLogin"),
        document.getElementById("openLogin2"),
        document.getElementById("openLogin3")
    ];

    openBtns.forEach(btn => {
        if(btn) {
            btn.onclick = () => {
                loginModal.style.display = "flex";
                loginModal.setAttribute("aria-hidden", "false");
            };
        }
    });

    if (close) {
        close.onclick = () => {
            loginModal.style.display = "none";
            loginModal.setAttribute("aria-hidden", "true");
        };
    }

    // Modalın dışına tıklayınca kapatma
    window.onclick = function(event) {
        if (event.target == loginModal) {
            loginModal.style.display = "none";
        }
    }

    const roleButtons = document.querySelectorAll(".role-option");
    const roleInput = document.getElementById("selectedRoleInput");
    const roleHint = document.getElementById("roleHint");

    roleButtons.forEach(button => {
      button.addEventListener("click", function() {
        roleButtons.forEach(b => {
            b.classList.remove("active");
            b.setAttribute("aria-pressed", "false");
        });
        
        this.classList.add("active");
        this.setAttribute("aria-pressed", "true");
        
        const selectedRole = this.getAttribute("data-role");
        if(roleInput) roleInput.value = selectedRole;

        if(selectedRole === 'student') {
            roleHint.textContent = "Ogrenci olarak devam edilecek.";
        } else {
            roleHint.textContent = "Kulup olarak devam edilecek.";
        }
      });
    });

    <?php if(!empty($mesaj)): ?>
        loginModal.style.display = "flex";
        loginModal.setAttribute("aria-hidden", "false");
    <?php endif; ?>
  </script>
</body>
</html>