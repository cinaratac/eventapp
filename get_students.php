<?php
session_start();
require_once 'db.php';

if (!isset($_GET['event_id'])) exit;

$event_id = (int)$_GET['event_id'];
$club_id = $_SESSION['kullanici_id'];

$query = $db->prepare("
    SELECT sp.first_name, sp.last_name, u.email 
    FROM event_registrations er
    JOIN users u ON er.student_id = u.id
    LEFT JOIN student_profiles sp ON u.id = sp.user_id
    WHERE er.event_id = ?
");
$query->execute([$event_id]);
$students = $query->fetchAll(PDO::FETCH_ASSOC);

if (count($students) > 0) {
    echo "<table class='student-list-table'>";
    echo "<tr><th>İsim Soyisim</th><th>Email</th></tr>";
    foreach ($students as $s) {
        echo "<tr><td>" . htmlspecialchars($s['first_name'] . " " . $s['last_name']) . "</td><td>" . htmlspecialchars($s['email']) . "</td></tr>";
    }
    echo "</table>";
} else {
    echo "<p style='margin-top:15px; color:#666;'>Henüz kayıtlı öğrenci yok.</p>";
}
?>