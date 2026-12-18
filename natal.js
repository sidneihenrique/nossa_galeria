// Tema de Natal: cria os enfeites (pisca-pisca, gorros e neve) e fecha a abertura. O visual e o
// prefers-reduced-motion ficam no natal.css, que também explica como tirar o tema.
(() => {
    'use strict';

    const LIGHTS = 24;
    const SNOWFLAKES = 32;

    const header = document.querySelector('header');
    const random = (min, max) => min + Math.random() * (max - min);

    function addLights() {
        const lights = document.createElement('ul');
        lights.className = 'christmas-lights';
        lights.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < LIGHTS; i++) lights.append(document.createElement('li'));
        header.prepend(lights);
    }

    function addHats() {
        header.querySelectorAll('.stickers img').forEach((sticker) => {
            const wrapper = document.createElement('span');
            wrapper.className = 'hat-wrapper';

            const hat = document.createElement('img');
            hat.className = 'santa-hat';
            hat.src = './assets/natal-gorro.svg';
            hat.alt = '';

            sticker.replaceWith(wrapper);
            wrapper.append(sticker, hat);
        });
    }

    function addSnow(container) {
        const snow = document.createElement('div');
        snow.className = 'snow';
        snow.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < SNOWFLAKES; i++) {
            const flake = document.createElement('span');
            const duration = random(8, 16);
            flake.style.setProperty('--left', `${random(0, 100)}%`);
            flake.style.setProperty('--size', i % 3 ? '4px' : '8px');
            flake.style.setProperty('--drift', `${random(-40, 40)}px`);
            flake.style.setProperty('--duration', `${duration}s`);
            // Atraso negativo: a neve já começa espalhada pela tela
            flake.style.setProperty('--delay', `${-random(0, duration)}s`);
            snow.append(flake);
        }
        container.append(snow);
    }

    // A abertura some sozinha pelo natal.css; aqui um toque adianta e ela sai da página
    function setUpIntro() {
        const intro = document.getElementById('christmas-intro');
        if (!intro) return;

        addSnow(intro);
        intro.addEventListener('click', () => intro.classList.add('is-leaving'));
        intro.addEventListener('animationend', (event) => {
            if (event.target === intro) intro.remove();
        });
    }

    setUpIntro();
    addLights();
    addHats();
    addSnow(document.body);
})();
