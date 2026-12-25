(() => {
    const hero = document.querySelector('.home-hero');
    const menu = document.querySelector('.home-menu');
    const gallery = hero.querySelector('.home-gallery');
    const photos = hero.querySelector('.home-photos');
    const scenes = photos.querySelectorAll('.home-scene');
    const lighting = hero.querySelector('.home-light');
    const slider = lighting.querySelector('input');
    const current = gallery.querySelector('b');
    const [previous, next] = gallery.querySelectorAll('button');
    let index = 0;

    // Reserve room before the site's delayed cookie notice appears.
    if (!document.cookie.split('; ').includes('cookiteAccept=1')) {
        document.body.classList.add('home-cookie-pending');
        document.querySelector('#cookie_notification button').addEventListener('click', () => {
            document.body.classList.remove('home-cookie-pending');
        }, { once: true });
    }

    // Fade each circuit up gradually, starting with the indirect lighting.
    function ramp(value, start, end) {
        const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
        return t * t * (3 - 2 * t);
    }

    function updateLight() {
        const day = slider.valueAsNumber;
        const darkness = 1 - day / 100;
        photos.style.setProperty('--darkness', darkness);
        photos.style.setProperty('--led', ramp(darkness, .2, .63));
        photos.style.setProperty('--lamps', ramp(darkness, .38, .82));
        photos.style.setProperty('--spots', ramp(darkness, .56, .96));
        slider.style.setProperty('--level', day + '%');
        slider.setAttribute('aria-valuetext', day === 0 ? 'Ночь' : day === 100 ? 'День' : day + '% дневного света');
    }

    let lightFrame;
    slider.addEventListener('pointerdown', () => cancelAnimationFrame(lightFrame));
    slider.addEventListener('input', () => {
        cancelAnimationFrame(lightFrame);
        updateLight();
    });
    lighting.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => {
            cancelAnimationFrame(lightFrame);
            const from = slider.valueAsNumber;
            const to = Number(button.dataset.light);
            const start = performance.now();
            const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 6 * Math.abs(to - from);
            function tick(now) {
                const progress = duration ? ramp(now - start, 0, duration) : 1;
                slider.value = from + (to - from) * progress;
                updateLight();
                if (progress < 1) lightFrame = requestAnimationFrame(tick);
            }
            tick(start);
        });
    });
    updateLight();
    lighting.hidden = false;

    function prepareScene(scene) {
        scene.querySelectorAll('[data-src]').forEach(image => {
            image.src = image.dataset.src;
            image.removeAttribute('data-src');
        });
    }

    async function changePhoto(step) {
        index = (index + step + scenes.length) % scenes.length;
        const target = scenes[index];
        prepareScene(target);
        // Keep the old scene visible while downloading, including during rapid clicks.
        await Promise.allSettled([...target.querySelectorAll('img')].map(image => image.decode()));
        if (target !== scenes[index]) return;
        const active = photos.querySelector('.is-current');
        active.classList.remove('is-current');
        active.setAttribute('aria-hidden', 'true');
        target.classList.add('is-current');
        target.removeAttribute('aria-hidden');
        current.textContent = String(index + 1).padStart(2, '0');
    }

    window.addEventListener('load', () => prepareScene(scenes[1]), { once: true });
    previous.addEventListener('click', () => changePhoto(-1));
    next.addEventListener('click', () => changePhoto(1));
    gallery.hidden = false;

    // The existing popup handler on body opens the form before this listener runs.
    let returnFocus;
    document.addEventListener('click', event => {
        if (!menu.contains(event.target) || event.target.closest('a,button')) menu.open = false;
        const trigger = event.target.closest('.home-header [popupopen], .home-hero [popupopen]');
        if (trigger) {
            returnFocus = menu.contains(trigger) ? menu.querySelector('summary') : trigger;
            // Wait for the form to become visible before moving keyboard focus.
            const popup = document.querySelector('.popup.open');
            if (!popup) return;
            Promise.allSettled(popup.getAnimations().map(animation => animation.finished)).then(() => {
                if (popup.matches('.open') && !popup.contains(document.activeElement)) {
                    popup.querySelector('.nice-select, input.form-input')?.focus({ preventScroll: true });
                }
            });
        } else if (returnFocus && event.target.closest('[popupclose_js]')) {
            returnFocus.focus({ preventScroll: true });
            returnFocus = null;
        }
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && menu.open) {
            menu.open = false;
            menu.querySelector('summary').focus();
        } else if (event.key === 'Escape' && returnFocus && !document.querySelector('.popup .nice-select.open')) {
            document.querySelector('.popup.open .popup__close')?.click();
        }
    });
    menu.addEventListener('focusout', event => {
        if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
    });

    new IntersectionObserver(([entry]) => {
        document.body.classList.toggle('home-in-view', entry.isIntersecting);
    }).observe(hero);

    // Count company stats up from zero when the numbers row enters view.
    const numbersBlock = document.querySelector('.about-company__numbers');
    if (numbersBlock && typeof IntersectionObserver !== 'undefined' && typeof requestAnimationFrame !== 'undefined') {
        const counters = [...numbersBlock.querySelectorAll('div > p')]
            .map(el => ({ el, target: Number.parseInt(el.textContent.replace(/\D/g, ''), 10) }))
            .filter(counter => Number.isFinite(counter.target));
        const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (counters.length && !reduceMotion) {
            const duration = 1400;
            const stagger = 140;

            const animate = () => {
                const startedAt = performance.now();
                const tick = now => {
                    let done = true;
                    counters.forEach(({ el, target }, index) => {
                        const elapsed = now - startedAt - index * stagger;
                        const progress = Math.max(0, Math.min(1, elapsed / duration));
                        const eased = 1 - Math.pow(1 - progress, 3);
                        el.textContent = String(Math.round(target * eased));
                        if (progress < 1) done = false;
                    });
                    if (!done) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            };

            const observer = new IntersectionObserver(entries => {
                if (!entries.some(entry => entry.isIntersecting)) return;
                observer.disconnect();
                animate();
            }, { threshold: 0.35 });
            observer.observe(numbersBlock);
        }
    }
})();
