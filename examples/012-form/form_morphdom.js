// import htmx from "/node_modules/htmx.org/dist/htmx.esm.js";
// import radio from "radio";
import morphdom from "morphdom";

{
  const github = document.getElementById("github");
  github.href = "https://github.com/patrick-steele-idem/morphdom";
  github.textContent = "patrick-steele-idem/morphdom";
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

    morphdom(formElement.children[0], html);
  } catch (e) {
    console.log("catch: ", e);
  }
});
