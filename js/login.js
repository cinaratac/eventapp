const loginButtons = document.querySelectorAll(".login-btn, .hero-btn, .cta-btn")

const loginModal = document.getElementById("loginModal")

const closeLogin = document.getElementById("closeLogin")

loginButtons.forEach(btn => {

btn.addEventListener("click", () => {

loginModal.style.display = "flex"

})

})

closeLogin.addEventListener("click", () => {

loginModal.style.display = "none"

})