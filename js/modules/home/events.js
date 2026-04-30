const events = [
  {
    title: "AI Summit",
    date: "12 Mayis 2026",
    image: "images/event1.jpg"
  },
  {
    title: "Startup Meetup",
    date: "20 Mayis 2026",
    image: "images/event2.jpg"
  },
  {
    title: "Tech Conference",
    date: "30 Mayis 2026",
    image: "images/event3.jpg"
  }
];

function renderEvents(containerSelector = ".event-container") {
  const container = document.querySelector(containerSelector);
  if (!container) return;

  container.innerHTML = "";

  events.forEach((event) => {
    const card = document.createElement("div");
    card.className = "event-card";
    card.innerHTML = `
      <img src="${event.image}" alt="${event.title}">
      <h3>${event.title}</h3>
      <p>${event.date}</p>
      <button type="button">Detay</button>
    `;
    container.appendChild(card);
  });
}

export { renderEvents };
