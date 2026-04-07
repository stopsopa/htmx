// import htmx from "/node_modules/htmx.org/dist/htmx.esm.js";
// import radio from "radio";
import { Idiomorph } from "idiomorph";

{
  const github = document.getElementById("github");
  github.href = "https://github.com/bigskysoftware/idiomorph";
  github.textContent = "bigskysoftware/idiomorph";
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
  console.log("formElement: ", formElement);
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

    Idiomorph.morph(formElement.children[0], html);
  } catch (e) {
    console.log("catch: ", e);
  }
});
