const $ = (s) => document.querySelector(s);
const form = $("#form"), btn = $("#submit"), errBox = $("#error");
const num = (n) => parseFloat(form.elements[n].value);

const PRESETS = {
  safe: { person_age: 38, person_income: 95000, person_home_ownership: "MORTGAGE", person_emp_length: 9,
    loan_intent: "HOMEIMPROVEMENT", loan_grade: "A", loan_amnt: 8000, loan_int_rate: 7.5,
    cb_person_default_on_file: "N", cb_person_cred_hist_length: 14 },
  risky: { person_age: 23, person_income: 28000, person_home_ownership: "RENT", person_emp_length: 1,
    loan_intent: "MEDICAL", loan_grade: "E", loan_amnt: 15000, loan_int_rate: 18.5,
    cb_person_default_on_file: "Y", cb_person_cred_hist_length: 2 },
};

function updatePct() {
  const a = num("loan_amnt"), i = num("person_income");
  $("#pct").textContent = a > 0 && i > 0 ? Math.round((a / i) * 100) + "%" : "—";
}
form.addEventListener("input", updatePct);

document.querySelectorAll("[data-preset]").forEach((b) =>
  b.addEventListener("click", () => {
    for (const [k, v] of Object.entries(PRESETS[b.dataset.preset])) form.elements[k].value = v;
    updatePct();
  })
);

function countUp(el, to, ms = 1400) {
  const start = performance.now();
  const tick = (t) => {
    const p = Math.min((t - start) / ms, 1), e = 1 - Math.pow(1 - p, 3);
    el.textContent = (to * e).toFixed(1);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function show(r) {
  const pct = r.default_probability * 100;
  $("#idle").hidden = true;
  $("#out").hidden = false;
  // swing needle: 0% = -90deg, 100% = +90deg
  $("#thr").style.transform = `rotate(${r.threshold * 180 - 90}deg)`;
  $("#needle").style.transform = `rotate(${r.default_probability * 180 - 90}deg)`;
  countUp($("#prob"), pct);

  const high = r.default_prediction === 1;
  const badge = $("#badge");
  badge.className = "badge " + (high ? "high" : "low");
  badge.textContent = r.Result;
  badge.style.animation = "none"; void badge.offsetWidth; badge.style.animation = "";
  $("#note").textContent = `The dark tick on the dial marks the decision cutoff at ${(r.threshold * 100).toFixed(1)}%. ` +
    (high ? "This application lands above it." : "This application lands below it.");
  const box = $(".result");
  box.classList.remove("shake");
  if (high) { void box.offsetWidth; box.classList.add("shake"); }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errBox.hidden = true;
  if (!form.checkValidity()) { form.reportValidity(); return; }

  const body = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    body[el.name] = el.type === "number" ? parseFloat(el.value) : el.value;
  }
  body.loan_percent_income = +(body.loan_amnt / body.person_income).toFixed(2);

  btn.classList.add("busy");
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000); // Render free tier may be waking up
    const res = await fetch("/predict", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(res.status === 422 ? "Some values look invalid. Check the fields and try again." : "The server returned an error. Try again.");
    show(await res.json());
  } catch (err) {
    errBox.textContent = err.name === "AbortError" ? "The server took too long to respond. It may be waking up, so try again in a moment." : err.message;
    errBox.hidden = false;
  } finally {
    btn.classList.remove("busy");
  }
});
