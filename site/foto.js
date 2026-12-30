"use strict";

ZeroData.ready.then(({ catalog }) => {
  const id = new URLSearchParams(location.search).get("item");
  const product = catalog.products.find(item => item.visible && item.id === id);
  const message = document.querySelector("#photo-message");
  if (!product) {
    message.textContent = "Esta foto está indisponível.";
    return;
  }
  const image = document.querySelector("#photo-image");
  document.title = `${product.name} | ${catalog.store.name}`;
  document.querySelector("#photo-store").textContent = catalog.store.name;
  document.querySelector("#photo-name").textContent = product.name;
  image.alt = product.name;
  image.addEventListener("load", () => { image.hidden = false; message.hidden = true; });
  image.addEventListener("error", () => { message.textContent = "Não foi possível carregar esta foto."; });
  image.src = product.image;
});
