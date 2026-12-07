function toggleMenu() {
    const button = document.getElementById("menuButton");
    const isOpen = button.getAttribute("aria-expanded") === "true";
    setMenuOpen(!isOpen);
}

function closeMenu() {
    setMenuOpen(false);
}

function setMenuOpen(open) {
    const button = document.getElementById("menuButton");
    button.setAttribute("aria-expanded", String(open));
    button.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    button.closest(".navbar").classList.toggle("is-menu-open", open);
}
