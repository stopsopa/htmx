// import htmx from "/node_modules/htmx.org/dist/htmx.esm.js";
import radio from "radio";
import morphdom from "morphdom";

document.querySelector("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = e.target.getAttribute("action");

  const formData = new FormData(e.target);
  const data = Object.fromEntries(formData.entries());
  console.log("form data: ", data);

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

    console.log("html: ", html);

    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    morphdom(e.target, tmp, { childrenOnly: true });
  } catch (e) {
    console.log("catch: ", e);
  }
});
