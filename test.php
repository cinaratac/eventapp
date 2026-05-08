<?php
include 'db.php'; // Bağlantı dosyanı çağır
$query = mysqli_query($conn, "SELECT * FROM users");
$result = mysqli_fetch_all($query, MYSQLI_ASSOC);
echo "<pre>";
print_r($result);
echo "</pre>";
?>