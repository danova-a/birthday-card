        // MÜZİK VE SES EFEKTLERİ İŞLEMLERİ
        const bgMusic = new Audio(CONFIG.musicFiles.bgMusic);
        bgMusic.loop = true;
        let isMusicManualPaused = false; // Kullanıcının elle kapatıp kapatmadığını takip eder

        const sparkleSound = new Audio(CONFIG.musicFiles.sparkleSound);
        const paperTearSound = new Audio(CONFIG.musicFiles.paperTearSound);

        // Ses çalan fonksiyon (Kasma yapmaması için çoklu çalma iptal edildi)
        function playLoudEffect(audioNode, multiplier) {
            // "Bazen çalıp bazen çalmama" (kesilme) hatasını önlemek için sesi klonlayıp taze bir şekilde çaldırıyoruz.
            const clone = audioNode.cloneNode();
            clone.play().catch(e => console.log("Ses efekti çalamadı: " + e.message));
        }

        let audioContext;
        let analyser;
        let microphone;
        let microphoneStream;
        let blowDetectRafId;
        let micInitPromise;
        let micPermissionDenied = false;
        let frequencyData;
        const BLOW_THRESHOLD = 72;
        let isCandleBlown = false;
        let micCooldown = false;
        const wishText = document.getElementById('wishText');

        function pauseBlowDetection() {
            if (blowDetectRafId) {
                cancelAnimationFrame(blowDetectRafId);
                blowDetectRafId = null;
            }
        }

        function stopMicrophone() {
            if (microphoneStream) {
                microphoneStream.getTracks().forEach(track => track.stop());
                microphoneStream = null;
            }
            if (audioContext) {
                if (audioContext.state !== 'closed') {
                    audioContext.close().catch(() => { });
                }
                audioContext = null;
            }
            analyser = null;
            microphone = null;
            micInitPromise = null;
        }

        async function ensureMicrophoneReady() {
            if (micPermissionDenied) return false;
            if (micInitPromise) return micInitPromise;

            if (audioContext && analyser && microphoneStream) {
                if (audioContext.state === 'suspended') {
                    await audioContext.resume().catch(() => { });
                }
                return true;
            }

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                return false;
            }

            micInitPromise = (async () => {
                try {
                    microphoneStream = await navigator.mediaDevices.getUserMedia({
                        audio: {
                            echoCancellation: true,
                            noiseSuppression: true,
                            autoGainControl: true
                        }
                    });
                    audioContext = new (window.AudioContext || window.webkitAudioContext)();
                    analyser = audioContext.createAnalyser();
                    analyser.fftSize = 256;
                    analyser.smoothingTimeConstant = 0.8;

                    microphone = audioContext.createMediaStreamSource(microphoneStream);
                    microphone.connect(analyser);
                    frequencyData = new Uint8Array(analyser.frequencyBinCount);

                    if (audioContext.state === 'suspended') {
                        await audioContext.resume().catch(() => { });
                    }
                    return true;
                } catch (err) {
                    micPermissionDenied = true;
                    console.error("Mikrofon izni alınamadı:", err);
                    return false;
                } finally {
                    micInitPromise = null;
                }
            })();

            return micInitPromise;
        }

        function startBlowDetection() {
            if (blowDetectRafId || !analyser || !frequencyData || isCandleBlown) return;

            if (audioContext && audioContext.state === 'suspended') {
                audioContext.resume().catch(() => { });
            }

            const detectBlow = () => {
                if (isCandleBlown || !analyser || !frequencyData) {
                    blowDetectRafId = null;
                    return;
                }

                analyser.getByteFrequencyData(frequencyData);
                let sum = 0;
                for (let i = 0; i < frequencyData.length; i++) {
                    sum += frequencyData[i];
                }
                const average = sum / frequencyData.length;

                if (average > BLOW_THRESHOLD && !micCooldown) {
                    blowOutCandle();
                    blowDetectRafId = null;
                    return;
                }

                blowDetectRafId = requestAnimationFrame(detectBlow);
            };

            blowDetectRafId = requestAnimationFrame(detectBlow);
        }

        function showSmoke(candle) {
            candle.querySelectorAll('.candle-smoke').forEach((smoke) => {
                smoke.classList.remove('puff-bubble');
                void smoke.offsetWidth;
                smoke.classList.add('puff-bubble');
            });
        }

        function setNightState(active) {
            isCandleBlown = active;
            if (active) {
                pauseBlowDetection();
                stopMicrophone(); // Gece modunda mikrofonu tamamen kapat
                startShootingStars();
            } else {
                startBlowDetection();
                stopShootingStars();
            }
            document.documentElement.classList.toggle('night-mode', active);
            document.body.classList.toggle('night-mode', active);
            if (wishText) wishText.classList.toggle('show', active);

            // Gece/Gündüz geçişinde konfeti patlat
            createSideConfetti();

            // Müzik devam etsin (Eğer mikrofon kapatma işlemi müziği durdurursa geri başlat)
            if (active && bgMusic && bgMusic.paused && !isMusicManualPaused) {
                bgMusic.play().catch(e => { });
            }

            // Canvas yıldızlarını güncelle (Global bir fonksiyon olarak çağıracağız)
            if (window.updateCanvasNightMode) {
                window.updateCanvasNightMode(active);
            }
        }

        // --- SHOOTING STAR LOGIC ---
        let shootingStarInterval = null;
        let starTimeout = null;

        function startShootingStars() {
            if (shootingStarInterval || starTimeout) return;
            starTimeout = setTimeout(() => {
                if (!document.body.classList.contains('night-mode')) return;
                spawnShootingStar();
                shootingStarInterval = setInterval(() => {
                    if (!document.body.classList.contains('night-mode')) {
                        stopShootingStars();
                        return;
                    }
                    spawnShootingStar();
                }, 10000 + Math.random() * 8000);
            }, 5000);
        }

        function stopShootingStars() {
            if (starTimeout) {
                clearTimeout(starTimeout);
                starTimeout = null;
            }
            if (shootingStarInterval) {
                clearInterval(shootingStarInterval);
                shootingStarInterval = null;
            }
            document.querySelectorAll('.shooting-star').forEach(s => s.remove());
        }

        // Prevent stars from accumulating and bursting when tab is in background
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                stopShootingStars();
            } else {
                if (document.body.classList.contains('night-mode')) {
                    startShootingStars();
                }
            }
        });

        function createStarSparkle(x, y) {
            const colors = ['#ffffff', '#fff5f8', '#ffd7e8', '#ffd700'];
            const count = 30;
            const fragment = document.createDocumentFragment();
            for (let i = 0; i < count; i++) {
                const sparkle = document.createElement('div');
                sparkle.classList.add('confetti');
                const color = colors[Math.floor(Math.random() * colors.length)];
                const size = 3 + Math.random() * 5;
                const duration = 0.5 + Math.random() * 0.5;
                const angle = Math.random() * 360;
                const distance = 30 + Math.random() * 50;
                const tx = Math.cos(angle * Math.PI / 180) * distance;
                const ty = Math.sin(angle * Math.PI / 180) * distance;
                sparkle.style.left = x + 'px';
                sparkle.style.top = y + 'px';
                sparkle.style.width = size + 'px';
                sparkle.style.height = size + 'px';
                sparkle.style.backgroundColor = color;
                sparkle.style.borderRadius = '50%';
                sparkle.style.setProperty('--tx', tx + 'px');
                sparkle.style.setProperty('--ty', ty + 'px');
                sparkle.style.animation = `confettiBurst ${duration}s ease-out forwards`;
                fragment.appendChild(sparkle);
                attachConfettiAutoCleanup(sparkle, duration * 1000);
            }
            document.body.appendChild(fragment);
        }

        function spawnShootingStar() {
            if (!document.body.classList.contains('night-mode')) return;

            // Modal veya overlay açıksa kayan yıldız oluşturma (Görünürlük ve performans için)
            const isGameActive = document.getElementById('gameModal').classList.contains('active');
            const isMwlActive = document.getElementById('mwlOverlay').classList.contains('active');
            const isBerryActive = document.getElementById('berryOverlay').style.display === 'block';
            const isLetterActive = document.getElementById('messageCard').style.display !== 'none';

            if (isGameActive || isMwlActive || isBerryActive || isLetterActive) return;

            const star = document.createElement('div');
            star.className = 'shooting-star';

            const startX = window.innerWidth * 0.4 + Math.random() * (window.innerWidth * 0.6);
            const startY = -50;

            star.style.left = startX + 'px';
            star.style.top = startY + 'px';

            const duration = 1.5 + Math.random() * 1.5;
            star.style.animation = `shooting ${duration}s linear forwards`;

            star.innerHTML = `
                <div class="star-tail"></div>
                <div class="star-core"></div>
            `;

            const catchStar = (e) => {
                e.stopPropagation();
                e.preventDefault();
                const rect = star.getBoundingClientRect();
                createStarSparkle(rect.left + 30, rect.top + 30);
                star.remove();
                document.getElementById('wishOverlay').classList.add('active');
            };

            star.addEventListener('pointerdown', catchStar);
            star.addEventListener('mousedown', catchStar);
            star.addEventListener('click', catchStar);
            star.addEventListener('touchstart', catchStar, { passive: false });

            star.addEventListener('animationend', () => {
                star.remove();
            });

            document.body.appendChild(star);
        }
        // --- END SHOOTING STAR LOGIC ---

        function setFlameState(flame, lit) {
            const candle = flame.closest('.candle');
            flame.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
            flame.dataset.lit = lit ? '1' : '0';
            if (lit) {
                flame.classList.remove('out');
                if (candle) {
                    candle.classList.remove('extinguished');
                    candle.style.removeProperty('height');
                    candle.style.removeProperty('border-radius');
                }
                flame.style.opacity = '1';
                flame.style.transform = 'translateX(-50%) scaleY(1)';
            } else {
                flame.classList.add('out');
                if (candle) {
                    const currentStyle = window.getComputedStyle(candle);
                    candle.style.setProperty('height', currentStyle.height, 'important');
                    candle.style.setProperty('border-radius', currentStyle.borderRadius, 'important');
                    candle.classList.add('extinguished');
                }
                flame.style.opacity = '0';
                flame.style.transform = 'translateX(-50%) scaleY(0.1)';
            }
        }

        function relightAllCandles() {
            document.querySelectorAll('.flame').forEach((flame) => setFlameState(flame, true));
            micCooldown = true;
            setTimeout(() => { micCooldown = false; }, 2000);
            setNightState(false);
        }

        function areAllCandlesOut() {
            const flames = document.querySelectorAll('.flame');
            return flames.length > 0 && Array.from(flames).every((flame) => flame.dataset.lit === '0');
        }

        function extinguishSingleCandle(candle) {
            const flame = candle.querySelector('.flame');
            if (!flame || flame.dataset.lit === '0') return;
            setFlameState(flame, false);
            showSmoke(candle);

            if (areAllCandlesOut()) {
                setNightState(true);
                playLoudEffect(sparkleSound, 9);
                setTimeout(() => {
                    createCenterConfetti();
                }, 300);
            }
        }

        function relightSingleCandle(candle) {
            const flame = candle.querySelector('.flame');
            if (!flame || flame.dataset.lit === '1') return;
            setFlameState(flame, true);
            micCooldown = true;
            setTimeout(() => { micCooldown = false; }, 2000);
            setNightState(false);
        }

        document.querySelectorAll('.flame').forEach((flame) => {
            flame.dataset.lit = '1';
        });

        document.querySelectorAll('.candle').forEach((candle) => {
            candle.addEventListener('click', (e) => {
                e.stopPropagation();
                if (bgMusic.paused && !isMusicManualPaused) bgMusic.play().catch(e => { });
                if (areAllCandlesOut()) {
                    relightAllCandles();
                } else {
                    const flame = candle.querySelector('.flame');
                    if (flame && flame.dataset.lit === '0') {
                        relightSingleCandle(candle);
                    } else {
                        extinguishSingleCandle(candle);
                    }
                }
            });
        });

        document.body.addEventListener('click', async () => {
            // Müzik başlatma (Sadece kullanıcı elle kapatmadıysa)
            if (bgMusic.paused && !isMusicManualPaused) {
                bgMusic.play().catch(e => { });
            }

            // Mikrofon izni ve üfleme algılama başlatma
            if (!isCandleBlown) {
                const ready = await ensureMicrophoneReady();
                if (ready) {
                    startBlowDetection();
                }
            }

            // iOS 13+ Sensör İzni Talebi
            if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                DeviceOrientationEvent.requestPermission()
                    .then(permissionState => {
                        if (permissionState === 'granted') {
                            window.addEventListener('deviceorientation', handleOrientation);
                        }
                    })
                    .catch(console.error);
            } else {
                window.addEventListener('deviceorientation', handleOrientation);
            }
        });

        let tiltX = 0;
        function handleOrientation(event) {
            if (event.gamma !== null) {
                // Gamma: -90 (sola tam yatık) ile 90 (sağa tam yatık) arası
                // Hassasiyeti ayarlamak için 0.4 ile çarpıyoruz
                tiltX = event.gamma * 0.4;
            }
        }

        function blowOutCandle() {
            const flames = document.querySelectorAll('.flame');
            const candles = document.querySelectorAll('.candle');

            const areAnyLit = Array.from(flames).some(f => f.dataset.lit === '1');

            if (flames.length && areAnyLit) {
                flames.forEach((flame) => {
                    setFlameState(flame, false);
                });
                candles.forEach((candle) => showSmoke(candle));
                setNightState(true);

                // Sihir ses efektini çal
                playLoudEffect(sparkleSound, 9);

                // Mumu söndürünce kutlama efekti
                setTimeout(() => {
                    createCenterConfetti();
                }, 300);
            }
        }

        // --- SAYAÇ BAŞLANGICI ---
        const counterEl = document.getElementById('timeCounter');
        let counterInterval = null;

        function updateCounter() {
            // Дата рождения (если задана в config.js) показывается вместо счётчика "вместе"
            if (CONFIG.birthdayDate && CONFIG.birthdayDate !== "") {
                if (counterEl) {
                    const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
                        'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
                    const bd = new Date(CONFIG.birthdayDate + 'T00:00:00');
                    counterEl.style.display = 'block';
                    counterEl.innerHTML = `🎂 <b>${bd.getDate()}</b> ${months[bd.getMonth()]} ${bd.getFullYear()} г.`;
                }
                return;
            }
            if (!CONFIG.startDate || CONFIG.startDate === "") {
                if (counterEl) counterEl.style.display = 'none';
                return;
            }
            const startDate = new Date(CONFIG.startDate);
            const now = new Date();
            const diff = now - startDate;
            if (diff < 0) return; // henüz o güne gelinmediyse
            const d = Math.floor(diff / (1000 * 60 * 60 * 24));
            const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
            const m = Math.floor((diff / 1000 / 60) % 60);
            const s = Math.floor((diff / 1000) % 60);
            if (counterEl) {
                counterEl.style.display = 'block';
                let timeStr = [];
                if (d > 0) timeStr.push(`<b>${d}</b> days`);
                if (h > 0) timeStr.push(`<b>${h}</b> hours`);
                if (m > 0) timeStr.push(`<b>${m}</b> mins`);
                if (s > 0 || timeStr.length === 0) timeStr.push(`<b>${s}</b> secs`);
                counterEl.innerHTML = timeStr.join(' ') + ' together';
            }
        }
        if (CONFIG.startDate && CONFIG.startDate !== "") {
            counterInterval = setInterval(updateCounter, 1000);
            updateCounter();
        } else if (CONFIG.birthdayDate && CONFIG.birthdayDate !== "") {
            updateCounter();
        } else {
            if (counterEl) counterEl.style.display = 'none';
        }

        function attachConfettiAutoCleanup(confetti, animationDurationMs) {
            let removed = false;
            const maxLifetimeMs = 5000;
            const fallbackMs = Math.min(maxLifetimeMs, Math.max(300, animationDurationMs + 150));

            const removeConfetti = () => {
                if (removed) return;
                removed = true;
                confetti.remove();
            };

            confetti.addEventListener('animationend', removeConfetti, { once: true });
            confetti.addEventListener('animationcancel', removeConfetti, { once: true });
            setTimeout(removeConfetti, fallbackMs);
        }

        // CONFETTI ANIMATION FROM SIDES
        function createSideConfetti() {
            const colors = ['#ffc9d9', '#ffd700', '#ffffff', '#ffe5ef', '#d9a4b8'];
            const confettiCountPerSide = 80;

            function spawnSideConfetti(origin) {
                for (let i = 0; i < confettiCountPerSide; i++) {
                    const confetti = document.createElement('div');
                    confetti.classList.add('confetti'); const color = colors[Math.floor(Math.random() * colors.length)]; const
                        duration = 2.5 + Math.random() * 2; const delay = Math.random() * 0.5; const size = 5 + Math.random() * 10;
                    const txBase = (window.innerWidth * 0.3) + Math.random() * (window.innerWidth * 0.4); const
                        tyBase = -(window.innerHeight * 0.5) - Math.random() * (window.innerHeight * 0.4);
                    confetti.style.bottom = '-10px'; confetti.style.top = 'auto'; confetti.style.width = size + 'px';
                    confetti.style.height = size + 'px'; confetti.style.backgroundColor = color;
                    confetti.style.borderRadius = Math.random() > 0.5 ? '50%' : '0%';
                    confetti.style.setProperty('--ty', tyBase + 'px');

                    confetti.style.animation = `confettiBurst ${duration}s cubic-bezier(0.25, 1, 0.5, 1) ${delay}s
                forwards`;

                    if (origin === 'left') {
                        confetti.style.left = '-10px';
                        confetti.style.setProperty('--tx', txBase + 'px');
                    } else {
                        confetti.style.right = '-10px';
                        confetti.style.left = 'auto';
                        confetti.style.setProperty('--tx', -txBase + 'px');
                    }

                    document.body.appendChild(confetti);
                    attachConfettiAutoCleanup(confetti, (duration + delay) * 1000);
                }
            }

            spawnSideConfetti('left');
            spawnSideConfetti('right');
        }

        function createCenterConfetti() {
            const colors = ['#ffc9d9', '#ffd700', '#ffffff', '#ffe5ef', '#d9a4b8'];
            const confettiCount = 100;
            const fragment = document.createDocumentFragment();

            for (let i = 0; i < confettiCount; i++) {
                const confetti = document.createElement('div');
                confetti.classList.add('confetti'); const color = colors[Math.floor(Math.random() * colors.length)];
                const duration = 1.2 + Math.random() * 1.5; const delay = Math.random() * 0.1; const angle = Math.random() *
                    360; const distance = 150 + Math.random() * 200; const tx = Math.cos(angle * Math.PI / 180) * distance;
                const ty = Math.sin(angle * Math.PI / 180) * distance; const size = 5 + Math.random() * 10;
                confetti.style.left = '50%'; confetti.style.top = '50%'; confetti.style.width = size + 'px';
                confetti.style.height = size + 'px'; confetti.style.backgroundColor = color;
                confetti.style.borderRadius = Math.random() > 0.5 ? '50%' : '0%';
                confetti.style.setProperty('--tx', tx + 'px');
                confetti.style.setProperty('--ty', ty + 'px');
                confetti.style.animation = `confettiBurst ${duration}s ease-out ${delay}s forwards`;

                fragment.appendChild(confetti);
                attachConfettiAutoCleanup(confetti, (duration + delay) * 1000);
            }
            document.body.appendChild(fragment);
        }

        function initNightSky() {
            const nightSky = document.getElementById('nightSky');
            if (!nightSky) return;

            const constellation = document.createElement('div');
            constellation.className = 'constellation-wrapper';

            // Coordinates for all A-Z constellations (standardized to X, Y percentages)
            const letterConstellations = {
                'A': {
                    points: [[50, 5], [20, 95], [80, 95], [35, 55], [65, 55]],
                    connections: [[0, 1], [0, 2], [3, 4]]
                },
                'B': {
                    points: [[15, 5], [15, 50], [15, 95], [75, 27], [75, 72]],
                    connections: [[0, 1], [1, 2], [0, 3], [3, 1], [1, 4], [4, 2]]
                },
                'C': {
                    points: [[80, 15], [40, 5], [15, 50], [40, 95], [80, 85]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4]]
                },
                'D': {
                    points: [[15, 5], [15, 95], [80, 50]],
                    connections: [[0, 1], [0, 2], [2, 1]]
                },
                'E': {
                    points: [[80, 5], [15, 5], [15, 50], [65, 50], [15, 95], [80, 95]],
                    connections: [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5]]
                },
                'F': {
                    points: [[80, 5], [15, 5], [15, 50], [65, 50], [15, 95]],
                    connections: [[0, 1], [1, 2], [2, 3], [2, 4]]
                },
                'G': {
                    points: [[80, 15], [40, 5], [15, 50], [40, 95], [80, 95], [80, 60], [55, 60]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
                },
                'H': {
                    points: [[15, 5], [15, 95], [15, 50], [85, 50], [85, 5], [85, 95]],
                    connections: [[0, 1], [2, 3], [4, 5]]
                },
                'I': {
                    points: [[20, 5], [50, 5], [80, 5], [50, 95], [20, 95], [80, 95]],
                    connections: [[0, 2], [1, 3], [4, 5]]
                },
                'J': {
                    points: [[25, 5], [55, 5], [85, 5], [55, 75], [20, 95], [15, 75]],
                    connections: [[0, 2], [1, 3], [3, 4], [4, 5]]
                },
                'K': {
                    points: [[5, 15], [12, 50], [8, 85], [45, 30], [80, 5], [50, 70], [85, 95]],
                    connections: [[0, 1], [1, 2], [1, 3], [3, 4], [1, 5], [5, 6]]
                },
                'L': {
                    points: [[15, 5], [15, 95], [80, 95]],
                    connections: [[0, 1], [1, 2]]
                },
                'M': {
                    points: [[15, 95], [15, 5], [50, 50], [85, 5], [85, 95]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4]]
                },
                'N': {
                    points: [[15, 95], [15, 5], [85, 95], [85, 5]],
                    connections: [[0, 1], [1, 2], [2, 3]]
                },
                'O': {
                    points: [[50, 5], [15, 50], [50, 95], [85, 50]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 0]]
                },
                'P': {
                    points: [[15, 95], [15, 50], [15, 5], [75, 27]],
                    connections: [[0, 2], [2, 3], [3, 1]]
                },
                'Q': {
                    points: [[50, 5], [15, 50], [50, 85], [85, 50], [65, 70], [90, 95]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5]]
                },
                'R': {
                    points: [[15, 95], [15, 50], [15, 5], [75, 27], [85, 95]],
                    connections: [[0, 2], [2, 3], [3, 1], [1, 4]]
                },
                'S': {
                    points: [[80, 20], [50, 5], [20, 35], [50, 50], [80, 65], [50, 95], [20, 80]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]]
                },
                'T': {
                    points: [[15, 5], [50, 5], [85, 5], [50, 95]],
                    connections: [[0, 2], [1, 3]]
                },
                'U': {
                    points: [[15, 5], [15, 75], [50, 95], [85, 75], [85, 5]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4]]
                },
                'V': {
                    points: [[15, 5], [50, 95], [85, 5]],
                    connections: [[0, 1], [1, 2]]
                },
                'W': {
                    points: [[15, 5], [30, 95], [50, 45], [70, 95], [85, 5]],
                    connections: [[0, 1], [1, 2], [2, 3], [3, 4]]
                },
                'X': {
                    points: [[15, 5], [85, 95], [85, 5], [15, 95]],
                    connections: [[0, 1], [2, 3]]
                },
                'Y': {
                    points: [[15, 5], [50, 50], [85, 5], [50, 95]],
                    connections: [[0, 1], [2, 1], [1, 3]]
                },
                'Z': {
                    points: [[15, 5], [85, 5], [15, 95], [85, 95]],
                    connections: [[0, 1], [1, 2], [2, 3]]
                }
            };

            // Get first letter of partner's name, normalize Turkish accents
            let rawLetter = (CONFIG.partnerName && CONFIG.partnerName.length > 0) ? CONFIG.partnerName.charAt(0).toUpperCase() : 'K';
            const normalizationMap = {
                'Ç': 'C', 'Ğ': 'G', 'İ': 'I', 'I': 'I', 'Ö': 'O', 'Ş': 'S', 'Ü': 'U'
            };
            let letter = normalizationMap[rawLetter] || rawLetter;
            
            // Fallback if not standard A-Z letter
            if (!letterConstellations[letter]) {
                letter = 'K';
            }

            const activeConstellation = letterConstellations[letter];
            // Apply organic wobble to make it look like a natural constellation rather than a straight block letter
            const points = activeConstellation.points.map((p, idx) => {
                // Determine a deterministic but organic offset for each point
                const wobbleX = (Math.sin(p[0] * 0.17 + idx * 0.5) * 6) + (Math.cos(p[1] * 0.23) * 3);
                const wobbleY = (Math.cos(p[0] * 0.19) * 6) + (Math.sin(p[1] * 0.31 + idx * 0.7) * 3);
                return [
                    Math.max(5, Math.min(95, p[0] + wobbleX)),
                    Math.max(5, Math.min(95, p[1] + wobbleY))
                ];
            });
            const connections = activeConstellation.connections;

            // SVG for connecting lines
            const svgNS = "http://www.w3.org/2000/svg";
            const svg = document.createElementNS(svgNS, "svg");
            svg.style.position = 'absolute';
            svg.style.top = '0';
            svg.style.left = '0';
            svg.style.width = '100%';
            svg.style.height = '100%';
            svg.style.zIndex = '-1';
            svg.style.overflow = 'visible';

            connections.forEach(conn => {
                const line = document.createElementNS(svgNS, "line");
                line.setAttribute("x1", points[conn[0]][0] + "%");
                line.setAttribute("y1", points[conn[0]][1] + "%");
                line.setAttribute("x2", points[conn[1]][0] + "%");
                line.setAttribute("y2", points[conn[1]][1] + "%");
                line.setAttribute("stroke", "rgba(255, 255, 255, 0.2)");
                line.setAttribute("stroke-width", "1");
                line.setAttribute("stroke-dasharray", "3,3");
                svg.appendChild(line);
            });
            constellation.appendChild(svg);

            points.forEach((point, index) => {
                const star = document.createElement('div');
                star.className = 'star constellation';
                star.style.left = `calc(${point[0]}% - 2px)`;
                star.style.top = `calc(${point[1]}% - 2px)`;
                const size = 3 + Math.random() * 2;
                star.style.width = size + 'px';
                star.style.height = size + 'px';
                star.style.animationDelay = (index * 0.3) + 's';
                constellation.appendChild(star);
            });

            nightSky.appendChild(constellation);
        }

        // Start confetti immediately when DOM is ready.
        document.addEventListener('DOMContentLoaded', () => {
            initNightSky();
            createSideConfetti();
        });

        const messageBtn = document.getElementById('messageBtn');
        const closeCardBtn = document.getElementById('closeCardBtn');
        const messageCard = document.getElementById('messageCard');
        const messagePhoto = document.getElementById('messagePhoto');
        const photoFallback = document.getElementById('photoFallback');

        if (messagePhoto) {
            messagePhoto.addEventListener('error', () => {
                messagePhoto.style.display = 'none';
                if (photoFallback) {
                    photoFallback.style.display = 'block';
                }
            });
        }

        function createGiftConfetti(element) {
            const rect = element.getBoundingClientRect();
            const colors = ['#ffc9d9', '#ffd700', '#ffffff', '#ffe5ef', '#d9a4b8'];
            const count = 120;
            const fragment = document.createDocumentFragment();

            for (let i = 0; i < count; i++) {
                const confetti = document.createElement('div');
                confetti.classList.add('confetti'); const color = colors[Math.floor(Math.random() *
                    colors.length)]; const size = 5 + Math.random() * 9; const duration = 1 + Math.random() * 0.7; const
                        delay = Math.random() * 0.25; const angle = -90 + (Math.random() * 100 - 50); const distance = 120 +
                            Math.random() * 140; const tx = Math.cos(angle * Math.PI / 180) * distance; const
                                ty = Math.sin(angle * Math.PI / 180) * distance; confetti.style.left = rect.left + rect.width / 2
                                    + 'px'; confetti.style.top = rect.top + rect.height / 2 + 'px'; confetti.style.width = size + 'px'
                    ; confetti.style.height = size + 'px'; confetti.style.backgroundColor = color;
                confetti.style.borderRadius = Math.random() > 0.5 ? '50%' : '0%';
                confetti.style.setProperty('--tx', tx + 'px');
                confetti.style.setProperty('--ty', ty + 'px');
                confetti.style.animation = `confettiBurst ${duration}s cubic-bezier(0.18, 0.89, 0.32, 1.28)
                        ${delay}s forwards`;

                fragment.appendChild(confetti);
                attachConfettiAutoCleanup(confetti, (duration + delay) * 1000);
            }
            document.body.appendChild(fragment);
        }

        const messageTextElement = messageCard.querySelector('p');
        const originalMessageText = messageTextElement.innerHTML;
        let typewriterTimeout = null;

        function startTypewriterEffect() {
            messageTextElement.innerHTML = '';
            messageTextElement.style.opacity = '1';
            let i = 0;
            const characters = Array.from(originalMessageText);

            function typeNext() {
                if (i < characters.length) {
                    messageTextElement.innerHTML += characters[i];
                    i++;
                    typewriterTimeout = setTimeout(typeNext, 30);
                }
            }
            typeNext();
        }
        messageBtn.addEventListener('click', () => {
            if (messageCard.style.display === 'none' || messageCard.style.display === '') {
                // Müzik sesi kısılmasın, kağıt efekti 9 kat yüksek sesle (9 kopya) çalsın
                playLoudEffect(paperTearSound, 9);
                setTimeout(() => createGiftConfetti(messageBtn), 50);
                setTimeout(() => {
                    messageCard.style.display = 'block';
                    messageCard.style.animation = 'cardSlideUp 0.5s ease-out';
                    messageBtn.style.display = 'none';

                    // Daktilo efektini başlat
                    clearTimeout(typewriterTimeout);
                    startTypewriterEffect();
                }, 200);
            }
        });

        closeCardBtn.addEventListener('click', () => {
            messageCard.style.animation = 'cardSlideDown 0.5s ease-out';
            clearTimeout(typewriterTimeout);

            setTimeout(() => {
                messageCard.style.display = 'none';
                messageBtn.style.display = 'block';
            }, 500);
        });

        function isPointerNearCandles(clientX, clientY) {
            const cluster = document.querySelector('.candles-cluster');
            if (!cluster) return false;
            const pad = 56;
            const r = cluster.getBoundingClientRect();
            return (
                clientX >= r.left - pad &&
                clientX <= r.right + pad &&
                clientY >= r.top - pad &&
                clientY <= r.bottom + pad
            );
        }

        let lastHeartTime = 0;
        document.addEventListener('mousemove', (e) => {
            const now = Date.now();
            if (now - lastHeartTime < 50 || isPointerNearCandles(e.clientX, e.clientY)) return;
            lastHeartTime = now;
            if (window.spawnCanvasTrailHeart) {
                window.spawnCanvasTrailHeart(e.clientX, e.clientY);
            }
        });

        document.addEventListener('touchmove', (e) => {
            const now = Date.now();
            if (now - lastHeartTime < 50) return;
            lastHeartTime = now;
            const t = e.touches[0];
            if (isPointerNearCandles(t.clientX, t.clientY)) return;
            if (window.spawnCanvasTrailHeart) {
                window.spawnCanvasTrailHeart(t.clientX, t.clientY);
            }
        });

        // Popping balloons
        // Dragging and Popping balloons
        document.querySelectorAll('.balloon').forEach(balloon => {
            let startX = 0, startY = 0;
            let isDragging = false;
            let hasDragged = false;

            // Mobilde balonu çekerken ekranın kaymasını engelle
            balloon.style.touchAction = 'none';

            balloon.addEventListener('pointerdown', function (e) {
                if (this.classList.contains('popped')) return;
                isDragging = true;
                hasDragged = false;
                startX = e.clientX;
                startY = e.clientY;
                this.style.transition = 'none';
                this.style.zIndex = '9999999';
                this.setPointerCapture(e.pointerId);
            });

            balloon.addEventListener('pointermove', function (e) {
                if (!isDragging) return;
                let dx = e.clientX - startX;
                let dy = e.clientY - startY;

                if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                    hasDragged = true;
                }

                // Elastik (lastik) hissi vermek için çekme mesafesini biraz yavaşlatıyoruz (0.5 ile çarpıyoruz)
                this.style.translate = `${dx * 0.5}px ${dy * 0.5}px`;
            });

            function endDrag(e) {
                if (!isDragging) return;
                isDragging = false;

                // Bırakıldığında tatlı bir yay (spring) efektiyle geri sekmesi için
                this.style.transition = 'translate 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)';
                this.style.translate = '0px 0px';
                this.style.zIndex = '';
                this.releasePointerCapture(e.pointerId);

                // Eğer kullanıcı çok sürüklemediyse (sadece tıkladıysa), balonu patlat!
                if (!hasDragged && !this.classList.contains('popped')) {
                    this.classList.add('popped');
                    let color = window.getComputedStyle(this).backgroundColor;
                    if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') color = '#ff5a8d';
                    createBalloonPopEffect(e.pageX, e.pageY, color);
                    showRomanticSentence(e.pageX, e.pageY);
                    checkAllBalloonsPopped();
                }
            }

            balloon.addEventListener('pointerup', endDrag);
            balloon.addEventListener('pointercancel', endDrag);
        });

        function checkAllBalloonsPopped() {
            const allBalloons = document.querySelectorAll('.balloon');
            const allPopped = Array.from(allBalloons).every(b => b.classList.contains('popped'));
            if (allPopped) {
                const nameEl = document.querySelector('.name');
                nameEl.classList.add('all-popped');

                // GECE MODUNDAYSA CINEMATIC ENDING TETIKLE
                if (document.body.classList.contains('night-mode')) {
                    setTimeout(startCinematicEnding, 500); // 2000ms -> 500ms
                }
            }
        }

        const romanticSentences = CONFIG.romanticSentences;

        let sentenceIndex = 0;

        function showRomanticSentence(x, y) {
            const sentence = document.createElement('div');
            sentence.classList.add('romantic-text-float');
            sentence.innerText = romanticSentences[sentenceIndex];

            // Move to the next sentence, loop back if at the end
            sentenceIndex = (sentenceIndex + 1) % romanticSentences.length;

            sentence.style.left = x + 'px';
            sentence.style.top = y + 'px';

            document.body.appendChild(sentence);

            // Remove from DOM after 4 seconds
            setTimeout(() => sentence.remove(), 4000);
        }

        function createBalloonPopEffect(x, y, color) {
            const count = 20;
            for (let i = 0; i < count; i++) {
                const particle = document.createElement('div');
                particle.classList.add('confetti');
                particle.style.backgroundColor = color;
                particle.style.width = '8px';
                particle.style.height = '8px';
                particle.style.borderRadius = '50%';
                particle.style.left = x + 'px';
                particle.style.top = y + 'px';
                particle.style.zIndex = '9999';

                const angle = Math.random() * Math.PI * 2;
                const distance = 40 + Math.random() * 80;
                const tx = Math.cos(angle) * distance;
                const ty = Math.sin(angle) * distance;

                particle.style.setProperty('--tx', tx + 'px');
                particle.style.setProperty('--ty', ty + 'px');
                particle.style.animation = `confettiBurst 0.6s ease-out forwards`;

                document.body.appendChild(particle);
                attachConfettiAutoCleanup(particle, 600);
            }
        }

        // NIGHT MODE FIREWORKS
        function createNightFirework(x, y) {
            const fragment = document.createDocumentFragment();
            const colors = ['#ff5a8d', '#ffce73', '#7b4789', '#4169e1', '#ff9ccf', '#ffffff'];
            // Reduce particle count to prevent layout thrashing/freezing
            const numParticles = 20 + Math.random() * 15;

            for (let i = 0; i < numParticles; i++) {
                const particle = document.createElement('div');
                particle.className = 'confetti';
                particle.style.position = 'absolute';
                particle.style.left = x + 'px';
                particle.style.top = y + 'px';
                particle.style.width = '4px';
                particle.style.height = '4px';
                particle.style.borderRadius = '50%';

                const color = colors[Math.floor(Math.random() * colors.length)];
                particle.style.backgroundColor = color;
                // Simplified shadow for GPU performance
                particle.style.boxShadow = `0 0 5px ${color}`;
                particle.style.zIndex = '99999';
                // Force hardware acceleration to prevent canvas thread blocking
                particle.style.willChange = 'transform, opacity';

                const angle = Math.random() * Math.PI * 2;
                const distance = 50 + Math.random() * 100;
                const tx = Math.cos(angle) * distance;
                const ty = Math.sin(angle) * distance + 40;

                particle.style.setProperty('--tx', tx + 'px');
                particle.style.setProperty('--ty', ty + 'px');

                const duration = 0.5 + Math.random() * 0.3;
                particle.style.animation = `confettiBurst ${duration}s cubic-bezier(0.25, 1, 0.5, 1) forwards`;

                fragment.appendChild(particle);
                attachConfettiAutoCleanup(particle, duration * 1000);
            }
            document.body.appendChild(fragment);
        }

        document.addEventListener('pointerdown', function (e) {
            if (document.body.classList.contains('night-mode')) {
                // Avoid firing on existing interactive elements
                if (e.target.closest('.spinning-wheel-container') ||
                    e.target.closest('.envelope-container') ||
                    e.target.closest('.balloon') ||
                    e.target.closest('.berry-overlay') ||
                    e.target.closest('.made-with-love-btn') ||
                    e.target.closest('.mwl-overlay')) {
                    return;
                }
                createNightFirework(e.pageX, e.pageY);
            }
        });

        // ========== MADE WITH LOVE LOGIC ==========
        const mwlBtn = document.getElementById('mwlBtn');
        const mwlOverlay = document.getElementById('mwlOverlay');
        const mwlClose = document.getElementById('mwlClose');

        function applyLettering(elementId) {
            const el = document.getElementById(elementId);
            if (!el) return;
            const text = el.innerText;
            el.innerHTML = '';
            for (let i = 0; i < text.length; i++) {
                const span = document.createElement('span');
                span.className = 'char' + (i + 1);
                span.innerHTML = text[i] === ' ' ? '&nbsp;' : text[i];
                el.appendChild(span);
            }
        }

        applyLettering('mwlTop');
        applyLettering('mwlBottom');

        mwlBtn.addEventListener('click', () => {
            mwlOverlay.classList.add('active');
            if (window.createjs) createjs.Ticker.paused = true;
        });
        mwlClose.addEventListener('click', () => {
            mwlOverlay.classList.remove('active');
            if (window.createjs) createjs.Ticker.paused = false;
        });
        mwlOverlay.addEventListener('click', (e) => {
            if (e.target === mwlOverlay) {
                mwlOverlay.classList.remove('active');
                if (window.createjs) createjs.Ticker.paused = false;
            }
        });


/* === CREATEJS HEARTS ANIMATION === */

        // Global Hız Kontrolü (Sinematik mod için)
        window.heartSpeedFactor = 1;

        (function () {
            var canvas = document.getElementById("heartsCanvas");
            var stage = new createjs.Stage(canvas);
            var container;

            function resizeCanvas() {
                canvas.width = window.innerWidth;
                canvas.height = window.innerHeight;
            }
            resizeCanvas();
            window.addEventListener('resize', resizeCanvas);

            var w = canvas.width;
            var h = canvas.height;

            container = new createjs.Container();
            stage.addChild(container);

            // Heart colors matching the pink/rose background
            var heartColors = [
                { h: 340, s: 80, lMin: 65, lMax: 85 },  // soft pink
                { h: 350, s: 70, lMin: 60, lMax: 80 },  // rose
                { h: 330, s: 60, lMin: 70, lMax: 90 },  // light pink
                { h: 0, s: 65, lMin: 70, lMax: 85 },    // warm blush
                { h: 320, s: 50, lMin: 65, lMax: 80 },  // mauve pink
                { h: 10, s: 75, lMin: 70, lMax: 85 }    // peach
            ];

            function createNewHeart() {
                var heart = new createjs.Shape();
                var palette = heartColors[Math.floor(Math.random() * heartColors.length)];
                var lightness = palette.lMin + Math.random() * (palette.lMax - palette.lMin);
                heart.graphics.beginFill(createjs.Graphics.getHSL(palette.h, palette.s, lightness));
                heart.graphics.moveTo(0, -12).curveTo(1, -20, 8, -20).curveTo(16, -20, 16, -10).curveTo(16, 0, 0, 12);
                heart.graphics.curveTo(-16, 0, -16, -10).curveTo(-16, -20, -8, -20).curveTo(-1, -20, 0, -12);
                heart.y = -100;
                container.addChild(heart);
            }

            for (var i = 0; i < 15; i++) {
                createNewHeart();
            }

            var currentHeartsCount = 15;
            var maxHeartsCount = window.innerWidth < 600 ? 25 : 50;

            var spawnInterval = setInterval(function () {
                if (currentHeartsCount < maxHeartsCount) {
                    createNewHeart();
                    currentHeartsCount++;
                } else {
                    clearInterval(spawnInterval);
                }
            }, 500);

            // STARS LOGIC IN CANVAS
            var starsContainer = new createjs.Container();
            starsContainer.alpha = 0;
            stage.addChildAt(starsContainer, 0); // Background stars at the back

            function createCanvasStars() {
                for (var i = 0; i < 40; i++) {
                    var star = new createjs.Shape();
                    var size = Math.random() * 2 + 1;
                    star.graphics.beginFill("#FFFFFF").drawCircle(0, 0, size);
                    star.x = Math.random() * canvas.width;
                    star.y = Math.random() * canvas.height;
                    star.alpha = Math.random() * 0.5 + 0.3;
                    starsContainer.addChild(star);
                }
            }
            createCanvasStars();

            window.updateCanvasNightMode = function (isNight) {
                createjs.Tween.get(starsContainer).to({ alpha: isNight ? 1 : 0 }, 1000);
            };

            // TRAIL HEARTS LOGIC
            var trailContainer = new createjs.Container();
            stage.addChild(trailContainer);

            window.spawnCanvasTrailHeart = function (x, y) {
                var heart = new createjs.Shape();
                var size = 8 + Math.random() * 8;
                var colors = ['#ff4d4d', '#ff6666', '#ff8080', '#ff9999', '#ffb3b3'];
                var color = colors[Math.floor(Math.random() * colors.length)];

                heart.graphics.beginFill(color);
                // Simple heart shape logic
                heart.graphics.moveTo(0, 0)
                    .curveTo(0, -size, -size, -size)
                    .curveTo(-size * 2, -size, -size * 2, 0)
                    .curveTo(-size * 2, size, 0, size * 2.5)
                    .curveTo(size * 2, size, size * 2, 0)
                    .curveTo(size * 2, -size, size, -size)
                    .curveTo(0, -size, 0, 0);

                heart.x = x;
                heart.y = y;
                heart.scale = 0.4 + Math.random() * 0.4;
                heart.alpha = 0.8;
                trailContainer.addChild(heart);

                createjs.Tween.get(heart)
                    .to({ y: y + 40, alpha: 0, scale: 0.1 }, 1000, createjs.Ease.sineOut)
                    .call(function () { trailContainer.removeChild(heart); });
            };

            // Use requestAnimationFrame synchronized mode at 60fps for butter smooth performance
            createjs.Ticker.timingMode = createjs.Ticker.RAF_SYNCHRONIZED;
            createjs.Ticker.framerate = 60;
            createjs.Ticker.on("tick", tick);

            function tick(event) {
                if (createjs.Ticker.paused) return;
                var w = canvas.width;
                var h = canvas.height;
                var l = container.numChildren;

                for (var i = 0; i < l; i++) {
                    var heart = container.getChildAt(i);
                    if (heart.y < -50) {
                        heart._x = Math.random() * w;
                        heart.y = h + Math.random() * 100 + 50;
                        heart.perX = (1 + Math.random() * 2) * h;
                        heart.offX = Math.random() * h;
                        heart.ampX = heart.perX * 0.1 * (0.15 + Math.random());
                        heart.velY = -Math.random() * 3 - 3;
                        heart.scale = Math.random() * 2 + 1;
                        heart._rotation = Math.random() * 40 - 20;
                        heart.alpha = (Math.random() * 0.5 + 0.05) * 0.9;
                    }
                    var int = (heart.offX + heart.y) / heart.perX * Math.PI * 2;
                    heart.y += (heart.velY * heart.scaleX / 2) * window.heartSpeedFactor;
                    // Jiroskop (tiltX) değerini x pozisyonuna ekleyerek kalplerin eğime göre kaymasını sağlıyoruz
                    heart.x = heart._x + Math.cos(int) * heart.ampX + (tiltX * (heart.scaleX * 2));
                    heart.rotation = heart._rotation + Math.sin(int) * 30 + (tiltX * 0.5);
                }

                // Göz kırpan yıldız efekti (Performans için sadece 5 tanesi değişsin, max 40 yıldız)
                if (starsContainer.alpha > 0.1) {
                    for (var j = 0; j < 5; j++) {
                        var rs = starsContainer.getChildAt(Math.floor(Math.random() * 40));
                        if (rs) rs.alpha = Math.random() * 0.5 + 0.3;
                    }
                }

                stage.update(event);
            }
        })();


/* === GAME & ENDING LOGIC === */

        // Wheel Game Interaction Logic
        // Music Toggle Logic (Consolidated & Manual Pause Protected)
        const musicToggle = document.getElementById('musicToggle');
        if (musicToggle) {
            const musicIcon = musicToggle.querySelector('i');
            musicToggle.addEventListener('click', (e) => {
                e.stopPropagation();
                if (bgMusic.paused) {
                    isMusicManualPaused = false;
                    bgMusic.play().catch(err => console.log("Müzik başlatılamadı:", err));
                } else {
                    isMusicManualPaused = true;
                    bgMusic.pause();
                }
            });

            // Müzik durumuna göre butonu otomatik güncelle
            bgMusic.addEventListener('play', () => {
                musicIcon.className = 'fa fa-volume-up';
                musicToggle.classList.remove('muted');
            });
            bgMusic.addEventListener('pause', () => {
                musicIcon.className = 'fa fa-volume-off';
                musicToggle.classList.add('muted');
            });
        }

        // Mobilde kalp fotolarının basılı kalmasını önlemek için resetleyici
        document.querySelectorAll('.heart-photo').forEach(photo => {
            photo.addEventListener('touchstart', () => {
                // Dokunulduğunda hover efekti tetiklenebilir
            });
            photo.addEventListener('touchend', () => {
                // Dokunma bittiğinde stili zorla temizleyelim (bazı tarayıcılarda hover takılı kalabiliyor)
                setTimeout(() => {
                    photo.style.transform = '';
                    photo.style.zIndex = '';
                }, 300);
            });
        });

        const wheelIcon = document.getElementById('wheelIcon');
        const gameModal = document.getElementById('gameModal');
        const closeGameModal = document.getElementById('closeGameModal');
        const wheel = document.getElementById('wheel');
        const spinButton = document.getElementById('spinButton');
        const heartBtn = document.querySelector('.game-section .fa-heart');
        const berryOverlay = document.getElementById('berryOverlay');
        const closeBerryOverlay = document.getElementById('closeBerryOverlay');

        // --- CINEMATIC ENDING LOGIC ---
        let isCinematicStarted = false;
        function startCinematicEnding() {
            if (isCinematicStarted) return;
            isCinematicStarted = true;

            document.body.classList.add('cinematic-mode');

            // Müzik Değişimi
            if (bgMusic) {
                let fadeVolume = bgMusic.volume;
                const fadeOutInterval = setInterval(() => {
                    if (fadeVolume > 0.05) {
                        fadeVolume -= 0.05;
                        bgMusic.volume = fadeVolume;
                    } else {
                        bgMusic.pause();
                        clearInterval(fadeOutInterval);

                        const slowMusic = new Audio(CONFIG.musicFiles.slowMusic);
                        slowMusic.loop = true;
                        slowMusic.volume = 0;
                        slowMusic.play().then(() => {
                            let fadeInVol = 0;
                            const fadeInInterval = setInterval(() => {
                                if (fadeInVol < 0.7) {
                                    fadeInVol += 0.02;
                                    slowMusic.volume = fadeInVol;
                                } else {
                                    clearInterval(fadeInInterval);
                                }
                            }, 100);
                        }).catch(err => console.log("Slow music play error:", err));
                    }
                }, 100);
            }

            // Yıldızları parlat
            const stars = document.querySelectorAll('.star');
            stars.forEach(star => {
                star.style.transition = 'all 4s ease';
                star.style.boxShadow = '0 0 15px 2px white';
                star.style.transform = `scale(${1.5 + Math.random()})`;
            });

            // Kalpleri yavaşlat (5 saniye içinde yumuşak geçiş)
            createjs.Tween.get(window).to({ heartSpeedFactor: 0.25 }, 5000, createjs.Ease.quadInOut);

            // FPS'i düşürerek yükü azalt (Sinematik modda akıcılık yerine atmosfer önemli)
            if (createjs.Ticker) {
                createjs.Ticker.framerate = 20;
            }

            // Yıldızların birleşerek yazıyı oluşturması (Hızlandırıldı - 1.6 saniye sonra başlasın)
            setTimeout(startStarGathering, 1600);
        }

        function startStarGathering() {
            const canvas = document.getElementById('starGatherCanvas');
            if (!canvas) return;
            const ctx = canvas.getContext('2d');
            const quoteEl = document.getElementById('cinematicQuote');

            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;

            // Yazı koordinatlarını hesaplamak için görünmez bir canvas kullan
            const offscreenCanvas = document.createElement('canvas');
            const octx = offscreenCanvas.getContext('2d');
            offscreenCanvas.width = canvas.width;
            offscreenCanvas.height = canvas.height;
            const style = window.getComputedStyle(quoteEl);
            // Daha sağlam bir font string'i oluşturalım
            octx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            octx.fillStyle = 'white';
            octx.textAlign = 'center';
            octx.textBaseline = 'middle';

            const lines = quoteEl.innerText.split('\n');
            // Satır aralığını da font size'a göre dinamik yapalım
            const fontSizeNum = parseFloat(style.fontSize);
            const lineHeight = fontSizeNum * 1.2;
            const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;

            lines.forEach((line, index) => {
                octx.fillText(line, canvas.width / 2, startY + index * lineHeight);
            });

            const imageData = octx.getImageData(0, 0, canvas.width, canvas.height);
            const pixels = imageData.data;
            const points = [];

            // Pikselleri örnekle (Mobilde daha sık örnekleme yaparak yazının net çıkmasını sağlıyoruz)
            const step = window.innerWidth < 768 ? 3 : 4;
            for (let y = 0; y < canvas.height; y += step) {
                for (let x = 0; x < canvas.width; x += step) {
                    const alpha = pixels[(y * canvas.width + x) * 4 + 3];
                    // Alpha eşiğini düşürerek kenar piksellerini de yakalıyoruz
                    if (alpha > 50) {
                        points.push({ x, y });
                    }
                }
            }

            // Parçacıkları (yıldızları) oluştur
            const particles = points.map(p => {
                const angle = Math.random() * Math.PI * 2;
                const dist = Math.max(canvas.width, canvas.height) * (0.4 + Math.random() * 0.4);
                return {
                    x: canvas.width / 2 + Math.cos(angle) * dist,
                    y: canvas.height / 2 + Math.sin(angle) * dist,
                    targetX: p.x,
                    targetY: p.y,
                    size: Math.random() * (window.innerWidth < 768 ? 1.5 : 2.0) + 0.5,
                    speed: 0.008 + Math.random() * 0.01,
                    delay: Math.random() * 150,
                    startTime: Date.now(),
                    reached: false,
                    shimmer: Math.random() * 10
                };
            });

            let animationFrame;
            function animate() {
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                const now = Date.now();
                let stillMoving = false;

                particles.forEach(p => {
                    if (now - p.startTime < p.delay) {
                        stillMoving = true;
                        return;
                    }

                    if (!p.reached) {
                        p.x += (p.targetX - p.x) * p.speed;
                        p.y += (p.targetY - p.y) * p.speed;

                        if (Math.abs(p.x - p.targetX) < 3.0 && Math.abs(p.y - p.targetY) < 3.0) {
                            p.reached = true;
                            p.x = p.targetX;
                            p.y = p.targetY;
                        } else {
                            stillMoving = true;
                        }
                    }

                    const opacity = 0.5 + Math.abs(Math.sin((now / 400) + p.shimmer)) * 0.5;

                    ctx.fillStyle = `rgba(255, 255, 255, ${opacity})`;
                    // Performans için arc yerine fillRect kullanıyoruz (Çok daha hafif)
                    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
                });

                if (!stillMoving) {
                    setTimeout(() => {
                        quoteEl.style.opacity = '1';
                        quoteEl.style.textShadow = '0 0 20px white, 0 0 40px rgba(255,255,255,0.5)';
                        canvas.style.transition = 'opacity 0.8s ease';
                        canvas.style.opacity = '0';
                        setTimeout(() => {
                            cancelAnimationFrame(animationFrame);
                            canvas.remove();
                        }, 800);
                    }, 60); // Bekleme süresi %20 daha hızlandırıldı (80ms -> 60ms)
                } else {
                    animationFrame = requestAnimationFrame(animate);
                }
            }

            animate();
        }
        // --- END CINEMATIC ENDING LOGIC ---

        wheelIcon.addEventListener('click', () => {
            playLoudEffect(sparkleSound, 7);
            gameModal.classList.add('active');
            if (window.createjs) createjs.Ticker.paused = true;
        });

        function closeWheelGame() {
            gameModal.classList.add('closing');
            setTimeout(() => {
                gameModal.classList.remove('active', 'closing');
                if (window.createjs) createjs.Ticker.paused = false;
            }, 650);
        }

        closeGameModal.addEventListener('click', closeWheelGame);

        gameModal.addEventListener('click', (e) => {
            if (e.target === gameModal || e.target.classList.contains('game-outer-container') || e.target.id === 'gameModal') {
                closeWheelGame();
            }
        });

        let spins = 0;
        spinButton.addEventListener('click', () => {
            spins++;
            const randDegree = Math.floor(Math.random() * 1800) + 1;
            const totalDegree = spins * 1800 + randDegree;
            wheel.style.transform = `rotate(${totalDegree}deg)`;
        });

        heartBtn.addEventListener('click', () => {
            berryOverlay.style.display = 'block';
            closeGameModal.style.display = 'none';
        });

        document.getElementById('closeWishOverlay').addEventListener('click', () => {
            document.getElementById('wishOverlay').classList.remove('active');
        });

        berryOverlay.addEventListener('click', (e) => {
            if (e.target === berryOverlay || e.target === closeBerryOverlay || e.target.tagName === 'H1' || e.target.classList.contains('berry-overlay')) {
                berryOverlay.style.display = 'none';
                if (typeof closeGameModal !== 'undefined') closeGameModal.style.display = 'block';
            }
        });

// ==========================================
// ❗ CONFIGURATION INITIALIZER ❗
// ==========================================

function initConfig() {
  // Page Title dynamically derived from partnerName
  document.title = `С днём рождения, ${CONFIG.partnerName}! 💜`;
  
  // Partner's Name
  const nameEl = document.querySelector('.name');
  if (nameEl) nameEl.textContent = CONFIG.partnerName;
  
  // Love Letter Text
  const letterPara = document.querySelector('.letter-card p');
  if (letterPara) letterPara.textContent = CONFIG.letterText;
  
  // Cover Image
  const coverImg = document.getElementById('messagePhoto');
  if (coverImg) {
    if (CONFIG.images.cover && CONFIG.images.cover !== "") {
      coverImg.src = CONFIG.images.cover;
    } else {
      // Фото не задано — прячем блок с фото и заглушку, чтобы письмо выглядело аккуратно
      const photoContainer = coverImg.closest('.photo-container');
      if (photoContainer) photoContainer.style.display = 'none';
      coverImg.style.display = 'none';
      const photoFallback = document.getElementById('photoFallback');
      if (photoFallback) photoFallback.style.display = 'none';
    }
  }
  
  // Memories Photos (Carousel)
  const memoriesContainer = document.querySelector('.heart-photos-container');
  if (memoriesContainer && CONFIG.images.memories) {
    memoriesContainer.innerHTML = '';
    CONFIG.images.memories.forEach(src => {
      const div = document.createElement('div');
      div.className = 'heart-photo';
      const img = document.createElement('img');
      img.src = src;
      img.alt = 'Memory';
      img.loading = 'lazy';
      div.appendChild(img);
      
      // Add touch listener to reset transform on mobile
      div.addEventListener('touchend', () => {
        setTimeout(() => {
          div.style.transform = '';
          div.style.zIndex = '';
        }, 300);
      });
      memoriesContainer.appendChild(div);
    });
    // Фото нет — убираем пустую рамку под «сердечки»
    if (CONFIG.images.memories.length === 0) memoriesContainer.style.display = 'none';
  }
  
  // Creator Info
  const mwlCity = document.querySelector('.mwl-city');
  if (mwlCity) mwlCity.textContent = CONFIG.creatorName;
}

// Run config initialization immediately when script loads
document.addEventListener('DOMContentLoaded', initConfig);
