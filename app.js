
let films = [];
let current = "all";

async function loadMovies() {
  try {
    const response = await fetch("movies.json");
    if (!response.ok) throw new Error("Database error");

    const data = await response.json();
    films = data.movies || [];
    render();
  } catch (error) {
    document.getElementById("movies").innerHTML =
      "<p>Kinolarni yuklashda xatolik yuz berdi.</p>";
  }
}

function filter(category, button) {
  current = category;
  document.querySelectorAll(".categories button")
    .forEach(b => b.classList.remove("active"));
  button.classList.add("active");
  render();
}

function render() {
  const query = document.getElementById("search").value.toLowerCase();

  const list = films.filter(f =>
    (current === "all" || f.category === current) &&
    f.title.toLowerCase().includes(query)
  );

  document.getElementById("movies").innerHTML = list.map(f => `
    <div class="movie" onclick="openMovie('${f.command}')">
      <img class="poster"
        src="${f.poster || ''}"
        alt="${f.title}"
        onerror="this.style.display='none'">
      <div class="info">
        <div class="name">${f.title}</div>
        <div class="command">${f.command}</div>
      </div>
    </div>
  `).join("");

  document.getElementById("empty").style.display =
    list.length ? "none" : "block";
}

function openMovie(command) {
  alert("Telegram bot hali ulanmagan: " + command);
}

loadMovies();
