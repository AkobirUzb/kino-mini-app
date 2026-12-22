
const films = [
  ["Terminator","/terminator","Action"],
  ["Fantastic Four","/f4","Marvel"],
  ["Thunderbolts","/thunderbolts","Marvel"],
  ["Transformers","/transformers","Action"],
  ["TV Series","/tvseries","Other"],
  ["Ant-Man","/antman","Marvel"],
  ["Hulk","/hulk","Marvel"],
  ["Ghost Rider","/ghost_rider","Marvel"],
  ["Spider-Man","/spiderman","Marvel"],
  ["TOP Movies","/top","Other"],
  ["Jim Carrey","/jim_carrey","Comedy"],
  ["Mission: Impossible","/mission_impossible","Action"],
  ["Fast & Furious","/forsaj","Action"],
  ["Home Alone","/homealone","Comedy"],
  ["Zamonlar osha","/zamonlarosha","Other"],
  ["Avengers","/qasoskorlar","Marvel"],
  ["Taxi","/taxi","Comedy"],
  ["Thor","/thor","Marvel"],
  ["Captain America","/ca","Marvel"],
  ["Iron Man","/ironman","Marvel"],
  ["Guardians of the Galaxy","/gog","Marvel"],
  ["Dune 3","/dyuna3","Other"],
  ["Avengers 5","/qasoskorlar5","Marvel"]
];

let current = "all";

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
    (current === "all" || f[2] === current) &&
    f[0].toLowerCase().includes(query)
  );

  document.getElementById("movies").innerHTML = list.map(f => `
    <div class="movie" onclick="openMovie('${f[1]}')">
      <div class="poster">${f[0]}</div>
      <div class="info">
        <div class="name">${f[0]}</div>
        <div class="command">${f[1]}</div>
      </div>
    </div>
  `).join("");

  document.getElementById("empty").style.display =
    list.length ? "none" : "block";
}

function openMovie(command) {
  alert("Telegram bot hali ulanmagan: " + command);
}

render();
