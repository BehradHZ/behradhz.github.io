// Public portfolio Easter egg only; no private material is protected by this code.
const form = document.querySelector("#unlock-form");
const password = document.querySelector("#password");
const cells = document.querySelector(".passcode-cells");
const slots = [...cells.children];
const status = document.querySelector("#unlock-status");
let resetTimer;
function draw() {
  const count = password.value.length;
  slots.forEach((slot, index) => {
    slot.classList.toggle("is-filled", index < count);
    slot.classList.toggle("is-current", index === count);
  });
}
function validate() {
  if (password.value.length !== 4) return;
  if (password.value === "2006") {
    clearTimeout(resetTimer);
    password.value = "";
    document.querySelector("#unlock-title").textContent = "Unlocked.";
    document.querySelector("#unlock-description").hidden = false;
    form.hidden = true;
    return;
  }
  status.textContent = "Incorrect passcode. Try again.";
  cells.classList.remove("is-invalid");
  void cells.offsetWidth;
  cells.classList.add("is-invalid");
  clearTimeout(resetTimer);
  resetTimer = setTimeout(() => {
    cells.classList.remove("is-invalid");
    password.value = "";
    draw();
    password.focus();
  }, 400);
}
password.addEventListener("input", () => {
  clearTimeout(resetTimer);
  cells.classList.remove("is-invalid");
  password.value = password.value.replace(/\D/g, "").slice(0, 4);
  status.textContent = "";
  draw();
  validate();
});
form.addEventListener("submit", (event) => { event.preventDefault(); validate(); });
draw();
