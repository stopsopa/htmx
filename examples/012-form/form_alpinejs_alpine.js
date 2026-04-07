// import htmx from "/node_modules/htmx.org/dist/htmx.esm.js";
// import radio from "radio";
import { morph } from "morph";

{
  const github = document.getElementById("github");
  github.href = "https://github.com/alpinejs/alpine/blob/v3.15.11/packages/morph/src/morph.js";
  github.textContent = "alpinejs/alpine";
}

{
  document.addEventListener("mouseover", (e) => {
    const target = e.target.closest("#hover");
    if (target && !target.contains(e.relatedTarget)) {
      document.querySelector("form").dispatchEvent(new Event("submit"));
    }
  });
}

document.querySelector("form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const formElement = e.target;

  const url = formElement.getAttribute("action");

  const formData = new FormData(formElement);

  const data = Object.fromEntries(formData.entries());

  try {
    const res = await fetch(url, {
      headers: {
        "X-fetch": "true",
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(data),
      method: "POST",
    });

    const html = await res.text();

    morph(formElement.children[0], html);
  } catch (e) {
    console.log("catch: ", e);
  }
});
