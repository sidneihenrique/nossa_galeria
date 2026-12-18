(() => {
    'use strict';

    const config = window.GALERIA_CONFIG;

    const WEEKDAYS = ['DOMINGO', 'SEGUNDA', 'TERÇA', 'QUARTA', 'QUINTA', 'SEXTA', 'SÁBADO'];
    const MONTHS_SHORT = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
    const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

    const header = document.querySelector('header');
    const grid = document.getElementById('card-grid');
    const template = document.getElementById('card-template');
    const countLabel = document.getElementById('photo-count');
    const emptyMessage = document.getElementById('gallery-empty');
    const sortButton = document.getElementById('sort-button');
    const filterButton = document.getElementById('filter-button');
    const filterForm = document.getElementById('filter-form');
    const filterStatus = document.getElementById('filter-status');
    const filterEmpty = document.getElementById('filter-empty');
    const clearFilterButton = document.getElementById('clear-filter');

    const form = document.getElementById('upload-form');
    const fileInput = form.elements.foto;
    const imagePreview = document.getElementById('dropzone-preview');
    const videoPreview = document.getElementById('dropzone-video');
    const dropzoneTitle = document.getElementById('dropzone-title');
    const dropzoneHint = document.getElementById('dropzone-hint');
    const sameDescLabel = document.getElementById('same-desc');
    const sameDescToggle = form.elements.mesmaDescricao;
    const perPhotoList = document.getElementById('photo-descriptions');
    const tokenField = document.getElementById('token-field');
    const tokenInput = form.elements.token;
    const forgetTokenButton = document.getElementById('forget-token');
    const dateInput = form.elements.data;
    const descInput = form.elements.descricao;
    const todayToggle = document.getElementById('use-today');
    const todayLabel = document.getElementById('today-label');
    const counter = document.getElementById('desc-counter');
    const formStatus = document.getElementById('form-status');
    const saveButton = form.querySelector('.save-button');
    const toast = document.getElementById('toast');

    const editForm = document.getElementById('edit-form');
    const editTitle = document.getElementById('edit-title');
    const editPreview = document.getElementById('edit-preview');
    const editTokenField = document.getElementById('edit-token-field');
    const editCounter = document.getElementById('edit-counter');
    const editStatus = document.getElementById('edit-status');
    const editSaveButton = editForm.querySelector('.save-button');
    const deleteButton = document.getElementById('delete-button');
    const deleteDialog = document.getElementById('delete-dialog');
    const deleteTitle = document.getElementById('delete-title');
    const deleteText = document.getElementById('delete-text');
    const deleteCancel = document.getElementById('delete-cancel');
    const deleteConfirm = document.getElementById('delete-confirm');

    let photos = [];

    // =====================
    // Datas
    // =====================

    const pad = (n, size = 2) => String(n).padStart(size, '0');

    const toIsoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    // "2026-09-27" -> Date local (sem deslocamento de fuso)
    function parseIsoDate(iso) {
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
        return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    }

    // Nome do arquivo = momento da publicação: 2026-10-14_15-30-12-123
    function timestampName(d = new Date()) {
        return `${toIsoDate(d)}_${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}-${pad(d.getMilliseconds(), 3)}`;
    }

    // =====================
    // Arquivo .txt
    // =====================
    //
    // data: 2026-09-27
    // descricao:
    // Texto livre, pode ter várias linhas.

    function buildInfoText(isoDate, description) {
        return `data: ${isoDate}\ndescricao:\n${description.trim()}\n`;
    }

    function parseInfoText(text) {
        const normalized = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
        const date = /^data:\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(normalized);
        const desc = /^descricao:[ \t]*\n?([\s\S]*)$/m.exec(normalized);
        return {
            date: date ? date[1] : null,
            description: desc ? desc[1].trim() : '',
        };
    }

    // =====================
    // Galeria
    // =====================

    async function loadPhotos() {
        let manifest;
        try {
            const response = await fetch(`./uploads/manifest.json?v=${Date.now()}`, { cache: 'no-store' });
            if (!response.ok) throw new Error(response.status);
            manifest = await response.json();
        } catch (error) {
            manifest = { fotos: [] };
        }

        const entries = await Promise.all((manifest.fotos || []).map(async (entry) => {
            let info = { date: null, description: '' };
            try {
                const response = await fetch(`./uploads/${encodeURIComponent(entry.info)}`, { cache: 'no-cache' }); // pode ter sido editado
                if (response.ok) info = parseInfoText(await response.text());
            } catch (error) { /* mostra a foto mesmo sem o .txt */ }

            // Cada entrada tem "imagem" ou "video"
            const file = entry.video || entry.imagem;

            return {
                name: entry.info.replace(/\.txt$/, ''),
                src: `./uploads/${encodeURIComponent(file)}`,
                isVideo: Boolean(entry.video),
                extension: fileExtension(file) || 'jpg',
                // Sem data no .txt, usa o dia da publicação (início do nome)
                date: info.date || entry.info.slice(0, 10),
                description: info.description,
            };
        }));

        photos = entries;
        render();
    }

    function sortPhotos() {
        // Mais recentes primeiro (pela data da foto; empate pelo momento da publicação)
        photos.sort((a, b) => b.date.localeCompare(a.date) || b.name.localeCompare(a.name));
    }

    // =====================
    // Ordem (mais recentes / mais antigas primeiro), lembrada no aparelho
    // =====================

    const SORT_KEY = 'galeria.ordem';
    let oldestFirst = (() => {
        try { return localStorage.getItem(SORT_KEY) === 'antigas'; } catch (error) { return false; }
    })();

    function updateSortButton() {
        sortButton.querySelector('span').textContent = oldestFirst ? 'Mais antigas' : 'Mais recentes';
        sortButton.setAttribute('aria-label', `Ordem: ${oldestFirst ? 'mais antigas' : 'mais recentes'} primeiro`);
    }

    function toggleSort() {
        oldestFirst = !oldestFirst;
        try { localStorage.setItem(SORT_KEY, oldestFirst ? 'antigas' : 'recentes'); } catch (error) { /* só nesta visita */ }
        updateSortButton();
        render();
        grid.scrollTop = 0;
    }

    // =====================
    // Filtro por data (um dia ou intervalo)
    // =====================

    let dateFilter = null; // { from, to } em AAAA-MM-DD; vazio = sem limite daquele lado

    const matchesFilter = (date) => !dateFilter
        || ((!dateFilter.from || date >= dateFilter.from) && (!dateFilter.to || date <= dateFilter.to));

    // "05/12" no ano atual, "05/12/25" nos outros
    function shortDate(iso) {
        const [year, month, day] = iso.split('-');
        return Number(year) === new Date().getFullYear() ? `${day}/${month}` : `${day}/${month}/${year.slice(2)}`;
    }

    function filterText() {
        const { from, to } = dateFilter;
        if (from === to) return shortDate(from);
        if (!to) return `desde ${shortDate(from)}`;
        if (!from) return `até ${shortDate(to)}`;
        return `${shortDate(from)}–${shortDate(to)}`;
    }

    function setFilter(filter) {
        dateFilter = filter;
        const text = filter ? filterText() : 'Data';
        filterButton.querySelector('span').textContent = text;
        filterButton.classList.toggle('is-active', Boolean(filter));
        filterButton.setAttribute('aria-label', filter ? `Filtro de data: ${text}. Alterar` : 'Filtrar por data');
        clearFilterButton.hidden = !filter;
        render();
        grid.scrollTop = 0;
    }

    function clearFilter() {
        filterForm.reset();
        updateFilterMode();
        setFilter(null);
        if (location.hash === '#filter') location.hash = '';
    }

    function updateFilterMode() {
        const mode = filterForm.elements.modo.value;
        filterForm.querySelectorAll('[data-mode]').forEach((field) => { field.hidden = field.dataset.mode !== mode; });
        showFilterStatus('');
    }

    function showFilterStatus(message) {
        filterStatus.textContent = message;
        filterStatus.hidden = !message;
    }

    function handleFilterSubmit(event) {
        event.preventDefault();
        const { modo, dia, de, ate } = filterForm.elements;
        const isRange = modo.value === 'intervalo';
        let from = isRange ? de.value : dia.value;
        let to = isRange ? ate.value : dia.value;

        if (!from && !to) {
            showFilterStatus(isRange ? 'Escolha pelo menos uma das datas.' : 'Escolha um dia.');
            return;
        }
        // Datas trocadas: conserta em vez de não achar nada
        if (from && to && from > to) {
            [from, to] = [to, from];
            de.value = from;
            ate.value = to;
        }

        showFilterStatus('');
        setFilter({ from, to });
        location.hash = '';
    }

    function render() {
        sortPhotos();
        // Nº 01 é sempre a foto mais antiga, qualquer que seja a ordem na tela
        const visible = photos.filter((photo) => matchesFilter(photo.date));
        const cards = photos.flatMap((photo, index) => (
            matchesFilter(photo.date) ? [createCard(photo, photos.length - index)] : []
        ));
        if (oldestFirst) cards.reverse();
        grid.replaceChildren(...cards);

        emptyMessage.hidden = photos.length > 0;
        filterEmpty.hidden = photos.length === 0 || visible.length > 0;
        updateHeader(); // com menos cards a grade pode voltar ao topo

        if (visible.length === 0) {
            countLabel.textContent = '0 fotos';
        } else {
            const oldest = parseIsoDate(photos[photos.length - 1].date);
            const videos = visible.filter((photo) => photo.isVideo).length;
            const total = countText(visible.length - videos, videos, ' · ');
            // Com vídeos o texto já fica comprido, então sai o "desde"; com filtro ele não faz sentido
            countLabel.textContent = oldest && !videos && !dateFilter
                ? `${total} · desde ${MONTHS_SHORT[oldest.getMonth()]} ${oldest.getFullYear()}`
                : total;
        }
    }

    // "3 fotos · 1 vídeo", "2 vídeos", "1 foto"…
    function countText(photoCount, videoCount, separator) {
        const parts = [];
        if (photoCount) parts.push(photoCount === 1 ? '1 foto' : `${photoCount} fotos`);
        if (videoCount) parts.push(videoCount === 1 ? '1 vídeo' : `${videoCount} vídeos`);
        return parts.join(separator);
    }

    const fileExtension = (name) => (/\.(\w+)$/.exec(name) || ['', ''])[1].toLowerCase();

    // Vídeo parado no primeiro quadro (#t=0.1 faz o iPhone desenhar a imagem)
    function createVideoThumb(src) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.src = `${src}#t=0.1`;
        return video;
    }

    // Copia o quadro para a tira de miniaturas do Fancybox (que também usa como capa)
    function setVideoPoster(link, video) {
        try {
            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = Math.round(320 * video.videoHeight / video.videoWidth);
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            link.dataset.thumbSrc = canvas.toDataURL('image/jpeg', 0.7);
        } catch (error) { /* fica sem miniatura */ }
    }

    function createCard(photo, number) {
        const card = template.content.firstElementChild.cloneNode(true);
        const id = `flip-${photo.name}`;
        const date = parseIsoDate(photo.date);
        const dateText = date ? `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}` : '';
        const description = photo.description || 'Sem descrição.';

        card.querySelector('.flip-toggle').id = id;
        card.querySelectorAll('.flip-button').forEach((label) => label.setAttribute('for', id));

        const link = card.querySelector('.photo');
        link.href = photo.src;
        link.dataset.caption = escapeHtml(dateText ? `${dateText} — ${description}` : description);
        // Nome do arquivo baixado: nos-dois-2026-10-09_10-50-19-865.jpg
        link.dataset.downloadFilename = `nos-dois-${photo.date}_${photo.name.slice(11)}.${photo.extension}`;

        const img = card.querySelector('img');
        if (photo.isVideo) {
            link.dataset.type = 'html5video';
            link.setAttribute('aria-label', `Assistir vídeo: ${photo.description || dateText}`);

            const badge = document.createElement('span');
            badge.className = 'play-badge';
            const icon = document.createElement('ion-icon');
            icon.setAttribute('name', 'play');
            badge.append(icon);

            const video = createVideoThumb(photo.src);
            video.addEventListener('loadeddata', () => setVideoPoster(link, video), { once: true });
            img.replaceWith(video, badge);
        } else {
            img.src = photo.src;
            img.alt = photo.description || `Foto de ${dateText}`;
        }

        card.querySelector('.weekday').textContent = date ? WEEKDAYS[date.getDay()] : '';
        card.querySelector('.date').textContent = dateText;
        card.querySelector('.description').textContent = description;
        card.querySelector('.photo-number').textContent = `Nº ${pad(number)}`;
        card.querySelector('.edit-button').addEventListener('click', () => openEditor(photo));

        return card;
    }

    function escapeHtml(text) {
        const span = document.createElement('span');
        span.textContent = text;
        return span.innerHTML;
    }

    // =====================
    // Cabeçalho compacto ao rolar
    // =====================
    //
    // Encolhe depois de COMPACT_AT px e só volta ao normal perto do topo. Encolher
    // aumenta a grade e diminui o quanto dá para rolar; por isso só encolhe se
    // sobrar rolagem (COMPACT_MIN_SCROLL), senão ficaria pulando entre os dois.

    const COMPACT_AT = 64;
    const EXPAND_AT = 8;
    const COMPACT_MIN_SCROLL = 320;

    function updateHeader() {
        const compact = header.classList.contains('is-compact');
        if (compact) {
            if (grid.scrollTop <= EXPAND_AT) header.classList.remove('is-compact');
        } else if (grid.scrollTop > COMPACT_AT && grid.scrollHeight - grid.clientHeight > COMPACT_MIN_SCROLL) {
            header.classList.add('is-compact');
        }
    }

    // =====================
    // Upload
    // =====================

    function updateTodayLabel() {
        const now = new Date();
        todayLabel.textContent = `Hoje, ${now.getDate()} de ${MONTHS_LONG[now.getMonth()]} de ${now.getFullYear()}`;
        dateInput.max = toIsoDate(now);
    }

    const counterText = (length) => (length ? `${length}/280` : 'até 280');

    function updateCounter() {
        counter.textContent = counterText(descInput.value.length);
    }

    const MAX_FILES = 20;
    const IMAGE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
    const VIDEO_EXTENSIONS = { 'video/mp4': 'mp4', 'video/x-m4v': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };
    let selectionUrls = [];

    const isVideoFile = (file) => file.type.startsWith('video/')
        || (!file.type && ['mp4', 'm4v', 'mov', 'webm'].includes(fileExtension(file.name)));

    // Alguns celulares não informam o tipo do arquivo: aí vale a extensão do nome
    function videoExtension(file) {
        if (file.type) return VIDEO_EXTENSIONS[file.type];
        const extension = fileExtension(file.name);
        return extension === 'm4v' ? 'mp4' : extension;
    }

    // Problema na seleção (texto para mostrar) ou '' se estiver tudo certo
    function selectionProblem(files) {
        if (files.length > MAX_FILES) return `Escolha no máximo ${MAX_FILES} arquivos por vez.`;
        const tooBig = files.find((file) => isVideoFile(file) && file.size > config.maxVideoSizeMb * 1024 * 1024);
        if (tooBig) {
            const size = Math.ceil(tooBig.size / 1024 / 1024);
            return `O vídeo ${tooBig.name} tem ${size} MB e o limite é ${config.maxVideoSizeMb} MB. Corte um trecho ou diminua a qualidade.`;
        }
        return '';
    }

    function clearPreview() {
        [imagePreview, videoPreview].forEach((element) => {
            element.hidden = true;
            element.removeAttribute('src');
        });
        videoPreview.load(); // solta o vídeo anterior
    }

    // Prévia do primeiro arquivo dentro do campo e, com vários, a lista de descrições
    function updateSelection() {
        selectionUrls.forEach((url) => URL.revokeObjectURL(url));
        clearPreview();
        perPhotoList.replaceChildren();

        const files = Array.from(fileInput.files);
        selectionUrls = files.map((file) => URL.createObjectURL(file));

        if (files.length) {
            const isVideo = isVideoFile(files[0]);
            const preview = isVideo ? videoPreview : imagePreview;
            preview.src = isVideo ? `${selectionUrls[0]}#t=0.1` : selectionUrls[0];
            preview.hidden = false;
        }

        selectionUrls.forEach((url, index) => {
            const item = document.createElement('div');
            item.className = 'photo-description';

            const isVideo = isVideoFile(files[index]);
            const label = `${isVideo ? 'Vídeo' : 'Foto'} ${index + 1}`;
            let thumb;
            if (isVideo) {
                thumb = createVideoThumb(url);
                thumb.setAttribute('aria-label', label);
            } else {
                thumb = document.createElement('img');
                thumb.src = url;
                thumb.alt = label;
            }

            const textarea = document.createElement('textarea');
            textarea.rows = 2;
            textarea.maxLength = 280;
            textarea.placeholder = `Descrição ${isVideo ? 'do vídeo' : 'da foto'} ${index + 1}`;

            item.append(thumb, textarea);
            perPhotoList.append(item);
        });

        const count = files.length;
        const videos = files.filter(isVideoFile).length;
        const selected = countText(count - videos, videos, ' e ');
        dropzoneTitle.textContent = `Escolhido: ${selected}`;
        dropzoneHint.textContent = count > 1 ? `${selected} · toque para trocar` : 'Toque para trocar';
        sameDescLabel.hidden = count < 2;
        showStatus(selectionProblem(files));
        updateDescriptionMode();
    }

    // Mesma descrição para todas (um campo) ou uma por foto (lista com miniaturas)
    function updateDescriptionMode() {
        const perPhoto = fileInput.files.length > 1 && !sameDescToggle.checked;
        perPhotoList.hidden = !perPhoto;
        descInput.hidden = perPhoto;
        counter.hidden = perPhoto;

        if (perPhoto) {
            // Começa cada campo com o texto que já estava escrito
            perPhotoList.querySelectorAll('textarea').forEach((textarea) => {
                if (!textarea.value) textarea.value = descInput.value;
            });
        }
    }

    // Formato que o navegador não mostra (ex.: HEIC): fica só o aviso "Escolhido: 1 foto"
    [imagePreview, videoPreview].forEach((element) => {
        element.addEventListener('error', () => {
            if (element.hasAttribute('src')) element.hidden = true;
        });
    });

    function showStatus(message) {
        formStatus.textContent = message;
        formStatus.hidden = !message;
    }

    let toastTimer;
    function showToast(message) {
        toast.textContent = message;
        toast.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
    }

    // Reduz fotos grandes de celular para algo leve para o site
    async function prepareImage(file) {
        if (!('createImageBitmap' in window)) return file;
        try {
            const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
            const scale = Math.min(1, config.maxImageSide / Math.max(bitmap.width, bitmap.height));
            const isWebFormat = /^image\/(jpeg|png|webp)$/.test(file.type);

            if (scale === 1 && isWebFormat && file.size <= 1.5 * 1024 * 1024) {
                bitmap.close();
                return file;
            }

            const canvas = document.createElement('canvas');
            canvas.width = Math.round(bitmap.width * scale);
            canvas.height = Math.round(bitmap.height * scale);
            canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            bitmap.close();

            const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', config.jpegQuality));
            return blob || file;
        } catch (error) {
            return file;
        }
    }

    // =====================
    // Envio direto para o GitHub
    // =====================
    //
    // Um único commit com a imagem ou vídeo, o .txt e o manifest.json atualizado,
    // feito pela API do GitHub com a chave (token) salva neste aparelho.

    const TOKEN_KEY = 'galeria.githubToken';

    function getToken() {
        try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (error) { return ''; }
    }

    function saveToken(token) {
        try { localStorage.setItem(TOKEN_KEY, token); } catch (error) { /* só vale para esta visita */ }
    }

    function forgetToken() {
        try { localStorage.removeItem(TOKEN_KEY); } catch (error) { /* nada salvo */ }
    }

    function updateTokenField() {
        const hasToken = Boolean(getToken());
        tokenField.hidden = hasToken;
        editTokenField.hidden = hasToken;
        forgetTokenButton.hidden = !hasToken;
    }

    async function github(token, path, options = {}) {
        const { owner, repo } = config.github;
        let response;
        try {
            response = await fetch(`https://api.github.com/repos/${owner}/${repo}${path}`, {
                ...options,
                cache: 'no-store',
                headers: {
                    Accept: 'application/vnd.github+json',
                    Authorization: `Bearer ${token}`,
                    'X-GitHub-Api-Version': '2022-11-28',
                    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
                },
            });
        } catch (error) {
            throw new Error('Não consegui falar com o GitHub. Verifique a internet.');
        }

        if (!response.ok) {
            const messages = {
                401: 'A chave do GitHub é inválida ou expirou. Cole uma nova.',
                403: 'A chave do GitHub não tem permissão para gravar no repositório.',
                404: 'A chave do GitHub não tem acesso ao repositório nossa_galeria.',
            };
            const error = new Error(messages[response.status] || `O GitHub recusou o envio (erro ${response.status}).`);
            error.status = response.status;
            throw error;
        }
        return response.json();
    }

    function blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
            reader.onerror = () => reject(new Error('Não consegui ler o arquivo.'));
            reader.readAsDataURL(blob);
        });
    }

    function base64ToText(base64) {
        const bytes = Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    }

    async function readRemoteManifest(token, commitSha) {
        try {
            const file = await github(token, `/contents/${config.github.uploadsPath}/manifest.json?ref=${commitSha}`);
            const manifest = JSON.parse(base64ToText(file.content));
            return Array.isArray(manifest.fotos) ? manifest : { fotos: [] };
        } catch (error) {
            if (error.status === 404) return { fotos: [] };
            throw error;
        }
    }

    // Faz um commit com o manifest.json e os arquivos que change(manifest) devolver.
    // Se alguém publicar ao mesmo tempo, o branch anda e a gente refaz o commit em cima.
    async function commitChange(token, message, change) {
        const { branch, uploadsPath } = config.github;

        for (let attempt = 1; ; attempt++) {
            const ref = await github(token, `/git/ref/heads/${branch}`);
            const head = ref.object.sha;
            const commit = await github(token, `/git/commits/${head}`);

            const manifest = await readRemoteManifest(token, head);
            const files = change(manifest);
            if (!files) return; // nada para mudar

            const tree = await github(token, '/git/trees', {
                method: 'POST',
                body: JSON.stringify({
                    base_tree: commit.tree.sha,
                    tree: [...files, { path: 'manifest.json', content: JSON.stringify(manifest, null, 4) + '\n' }]
                        .map((file) => ({ ...file, path: `${uploadsPath}/${file.path}`, mode: '100644', type: 'blob' })),
                }),
            });

            const newCommit = await github(token, '/git/commits', {
                method: 'POST',
                body: JSON.stringify({ message, tree: tree.sha, parents: [head] }),
            });

            try {
                await github(token, `/git/refs/heads/${branch}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ sha: newCommit.sha }),
                });
                return;
            } catch (error) {
                if (error.status !== 422 || attempt >= 3) throw error;
            }
        }
    }

    // items: [{ name, media, isVideo, extension, infoText }] — tudo vai no mesmo commit
    async function uploadToGithub(token, items, onProgress = () => {}) {
        const files = items.map((item) => ({
            ...item,
            mediaFile: `${item.name}.${item.extension}`,
            infoFile: `${item.name}.txt`,
        }));

        for (const [index, file] of files.entries()) {
            onProgress(index + 1, files.length);
            const blob = await github(token, '/git/blobs', {
                method: 'POST',
                body: JSON.stringify({ content: await blobToBase64(file.media), encoding: 'base64' }),
            });
            file.blobSha = blob.sha;
        }

        const names = files.map((file) => file.name);
        const videos = files.filter((file) => file.isVideo).length;
        const message = `Adiciona ${countText(files.length - videos, videos, ' e ')}\n\n${names.join('\n')}`;

        await commitChange(token, message, (manifest) => {
            const newInfos = new Set(files.map((file) => file.infoFile));
            manifest.fotos = manifest.fotos.filter((entry) => !newInfos.has(entry.info));
            files.forEach((file) => manifest.fotos.push({ [file.isVideo ? 'video' : 'imagem']: file.mediaFile, info: file.infoFile }));
            manifest.fotos.sort((a, b) => b.info.localeCompare(a.info));

            return files.flatMap((file) => [
                { path: file.mediaFile, sha: file.blobSha },
                { path: file.infoFile, content: file.infoText },
            ]);
        });
    }

    async function updateOnGithub(token, photo, infoText) {
        const infoFile = `${photo.name}.txt`;
        await commitChange(token, `Edita ${photo.isVideo ? '1 vídeo' : '1 foto'}\n\n${photo.name}`, (manifest) => {
            if (!manifest.fotos.some((entry) => entry.info === infoFile)) {
                throw new Error('Não encontrei mais este arquivo no álbum. Ele pode ter sido excluído em outro aparelho.');
            }
            return [{ path: infoFile, content: infoText }];
        });
    }

    async function deleteFromGithub(token, photo) {
        const infoFile = `${photo.name}.txt`;
        await commitChange(token, `Exclui ${photo.isVideo ? '1 vídeo' : '1 foto'}\n\n${photo.name}`, (manifest) => {
            const entry = manifest.fotos.find((item) => item.info === infoFile);
            if (!entry) return null; // já foi excluído em outro aparelho
            manifest.fotos = manifest.fotos.filter((item) => item !== entry);
            // sha null apaga o arquivo
            return [entry.video || entry.imagem, infoFile].map((path) => ({ path, sha: null }));
        });
    }

    async function handleSubmit(event) {
        event.preventDefault();
        showStatus('');

        const files = Array.from(fileInput.files);
        if (!files.length) {
            showStatus('Escolha uma foto ou vídeo primeiro.');
            return;
        }
        const problem = selectionProblem(files);
        if (problem) {
            showStatus(problem);
            return;
        }

        const isoDate = todayToggle.checked ? toIsoDate(new Date()) : dateInput.value;
        if (!parseIsoDate(isoDate)) {
            showStatus('Escolha a data ou marque "Hoje".');
            return;
        }

        const token = getToken() || tokenInput.value.trim();
        if (!token) {
            showStatus('Cole a chave do GitHub para guardar por aqui.');
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = 'Guardando…';

        try {
            const total = files.length;
            const perPhoto = total > 1 && !sameDescToggle.checked;
            const perPhotoInputs = perPhotoList.querySelectorAll('textarea');
            const publishedAt = Date.now();
            const items = [];

            for (const [index, file] of files.entries()) {
                if (total > 1) saveButton.textContent = `Preparando ${index + 1}/${total}…`;
                const isVideo = isVideoFile(file);
                const media = isVideo ? file : await prepareImage(file);
                const extension = isVideo ? videoExtension(file) : IMAGE_EXTENSIONS[media.type];
                if (!extension) {
                    const formats = isVideo ? 'MP4, MOV ou WEBM' : 'JPG, PNG, WEBP ou GIF';
                    throw new Error(`O arquivo ${file.name} está num formato não suportado (use ${formats}).`);
                }

                const description = (perPhoto ? perPhotoInputs[index].value : descInput.value).trim();
                items.push({
                    // 1 ms de diferença entre elas; a primeira escolhida fica com o horário mais
                    // recente, para aparecer primeiro entre fotos do mesmo dia
                    name: timestampName(new Date(publishedAt + (total - 1 - index))),
                    media,
                    isVideo,
                    extension,
                    description,
                    infoText: buildInfoText(isoDate, description),
                });
            }

            await uploadToGithub(token, items, (done) => {
                if (total > 1) saveButton.textContent = `Enviando ${done}/${total}…`;
            });
            saveToken(token);

            // Mostra na hora; para todo mundo aparece quando o GitHub Pages atualizar
            items.forEach((item) => {
                photos.push({
                    name: item.name,
                    src: URL.createObjectURL(item.media),
                    isVideo: item.isVideo,
                    extension: item.extension,
                    date: isoDate,
                    description: item.description,
                });
            });
            // Um filtro ativo não pode esconder o que acabou de ser guardado
            if (matchesFilter(isoDate)) render();
            else clearFilter();

            form.reset();
            updateSelection();
            updateCounter();
            updateTokenField();
            location.hash = '';
            const videos = items.filter((item) => item.isVideo).length;
            showToast(`Guardado: ${countText(total - videos, videos, ' e ')}! Em alguns minutos aparece no site para todo mundo.`);
        } catch (error) {
            if ([401, 403, 404].includes(error.status)) {
                forgetToken();
                updateTokenField();
            }
            showStatus(error.message);
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = 'Guardar';
        }
    }

    // =====================
    // Edição e exclusão
    // =====================

    let editing = null; // foto ou vídeo aberto na tela de edição

    function showEditStatus(message) {
        editStatus.textContent = message;
        editStatus.hidden = !message;
    }

    function updateEditCounter() {
        editCounter.textContent = counterText(editForm.elements.descricao.value.length);
    }

    function openEditor(photo) {
        editing = photo;
        const noun = photo.isVideo ? 'vídeo' : 'foto';

        let media;
        if (photo.isVideo) {
            media = createVideoThumb(photo.src);
            media.controls = true;
        } else {
            media = document.createElement('img');
            media.src = photo.src;
            media.alt = photo.description || 'Foto que está sendo editada';
        }
        editPreview.replaceChildren(media);

        editTitle.textContent = `EDITAR ${noun.toUpperCase()}`;
        deleteButton.querySelector('span').textContent = `Excluir ${noun}`;
        deleteTitle.textContent = photo.isVideo ? 'Excluir este vídeo?' : 'Excluir esta foto?';
        deleteText.textContent = `${photo.isVideo ? 'Ele' : 'Ela'} vai sair do nosso álbum e não dá para desfazer por aqui.`;

        editForm.elements.token.value = '';
        editForm.elements.data.value = photo.date;
        editForm.elements.data.max = toIsoDate(new Date());
        editForm.elements.descricao.value = photo.description;
        updateEditCounter();
        updateTokenField();
        showEditStatus('');
        location.hash = 'edit';
    }

    // Só fecha se a pessoa ainda estiver na tela deste item
    function closeEditor(photo) {
        if (editing === photo && location.hash === '#edit') location.hash = '';
    }

    function editToken() {
        const token = getToken() || editForm.elements.token.value.trim();
        if (!token) showEditStatus('Cole a chave do GitHub para editar ou excluir por aqui.');
        return token;
    }

    function setEditBusy(busy) {
        [editSaveButton, deleteButton, deleteCancel, deleteConfirm].forEach((button) => { button.disabled = busy; });
    }

    function handleEditError(error) {
        if ([401, 403, 404].includes(error.status)) {
            forgetToken();
            updateTokenField();
        }
        showEditStatus(error.message);
    }

    async function handleEditSubmit(event) {
        event.preventDefault();
        showEditStatus('');

        const photo = editing;
        if (!photo || editSaveButton.disabled) return;

        const date = editForm.elements.data.value;
        const description = editForm.elements.descricao.value.trim();
        if (!parseIsoDate(date)) {
            showEditStatus('Escolha a data.');
            return;
        }
        if (date === photo.date && description === photo.description) {
            closeEditor(photo);
            return;
        }

        const token = editToken();
        if (!token) return;

        setEditBusy(true);
        editSaveButton.textContent = 'Salvando…';
        try {
            await updateOnGithub(token, photo, buildInfoText(date, description));
            saveToken(token);
            Object.assign(photo, { date, description });
            render();
            updateTokenField();
            closeEditor(photo);
            showToast('Alterações salvas! Em alguns minutos aparecem no site para todo mundo.');
        } catch (error) {
            handleEditError(error);
        } finally {
            setEditBusy(false);
            editSaveButton.textContent = 'Salvar';
        }
    }

    function askToDelete() {
        showEditStatus('');
        if (editing && editToken()) deleteDialog.showModal();
    }

    async function handleDelete() {
        const photo = editing;
        const token = editToken();
        if (!photo || !token) {
            deleteDialog.close();
            return;
        }

        setEditBusy(true);
        deleteConfirm.textContent = 'Excluindo…';
        try {
            await deleteFromGithub(token, photo);
            saveToken(token);
            photos = photos.filter((item) => item !== photo);
            render();
            updateTokenField();
            closeEditor(photo);
            showToast(`${photo.isVideo ? 'Vídeo excluído' : 'Foto excluída'}. Em alguns minutos some do site para todo mundo.`);
        } catch (error) {
            handleEditError(error);
        } finally {
            deleteDialog.close();
            setEditBusy(false);
            deleteConfirm.textContent = 'Excluir';
        }
    }

    // =====================
    // Música de fundo
    // =====================
    //
    // Tenta tocar ao abrir; se o navegador bloquear (o normal, principalmente no
    // celular), começa no primeiro toque/clique na página. Se a pessoa pausar,
    // o site lembra e não toca sozinho nas próximas visitas.

    const music = document.getElementById('music');
    const musicButton = document.getElementById('music-button');
    const MUSIC_KEY = 'galeria.musicaPausada';

    function musicPausedByUser() {
        try { return localStorage.getItem(MUSIC_KEY) === '1'; } catch (error) { return false; }
    }

    function rememberMusicPaused(paused) {
        try { localStorage.setItem(MUSIC_KEY, paused ? '1' : '0'); } catch (error) { /* só nesta visita */ }
    }

    function updateMusicButton() {
        const playing = !music.paused;
        musicButton.querySelector('ion-icon').setAttribute('name', playing ? 'volume-high' : 'volume-mute');
        musicButton.setAttribute('aria-label', playing ? 'Pausar música' : 'Tocar música');
    }

    function playMusic() {
        return music.play().catch(() => { /* bloqueado até a pessoa interagir */ });
    }

    function startMusicOnFirstInteraction(event) {
        if (musicButton.contains(event.target)) return; // o próprio botão cuida disso
        ['pointerdown', 'keydown'].forEach((type) => document.removeEventListener(type, startMusicOnFirstInteraction));
        if (music.paused && !musicPausedByUser()) playMusic();
    }

    music.addEventListener('play', updateMusicButton);
    music.addEventListener('pause', updateMusicButton);
    musicButton.addEventListener('click', () => {
        if (music.paused) {
            rememberMusicPaused(false);
            playMusic();
        } else {
            rememberMusicPaused(true);
            music.pause();
        }
    });

    // Enquanto um vídeo toca no Fancybox a música para; volta quando ele é pausado,
    // termina ou é fechado (só se ela estava tocando antes).
    let musicWaitingForVideo = false;
    let playingVideo = null;

    function resumeMusicAfterVideo(event) {
        // Arrastar a barra do vídeo pausa e toca de novo: espera um pouco para confirmar
        setTimeout(() => {
            if (playingVideo !== event.target || !event.target.paused) return;
            playingVideo = null;
            if (musicWaitingForVideo) playMusic();
            musicWaitingForVideo = false;
        }, 400);
    }

    document.addEventListener('play', (event) => {
        const video = event.target;
        if (!video.matches('.fancybox__container video')) return;
        playingVideo = video;
        if (!music.paused) {
            musicWaitingForVideo = true;
            music.pause();
        }
        // Direto no vídeo: ao fechar, ele sai da página antes de avisar que pausou
        video.addEventListener('pause', resumeMusicAfterVideo);
    }, true);

    if (!musicPausedByUser()) {
        playMusic();
        ['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, startMusicOnFirstInteraction));
    }

    // =====================
    // Início
    // =====================

    updateTodayLabel();
    updateCounter();
    updateTokenField();
    updateSortButton();
    sortButton.addEventListener('click', toggleSort);
    filterForm.addEventListener('submit', handleFilterSubmit);
    filterForm.addEventListener('change', updateFilterMode);
    document.querySelectorAll('.clear-filter').forEach((button) => button.addEventListener('click', clearFilter));
    grid.addEventListener('scroll', updateHeader, { passive: true });
    descInput.addEventListener('input', updateCounter);
    forgetTokenButton.addEventListener('click', () => {
        forgetToken();
        tokenInput.value = '';
        updateTokenField();
        showToast('Chave do GitHub apagada deste aparelho.');
    });
    fileInput.addEventListener('change', updateSelection);
    sameDescToggle.addEventListener('change', updateDescriptionMode);
    form.addEventListener('submit', handleSubmit);
    editForm.addEventListener('submit', handleEditSubmit);
    editForm.elements.descricao.addEventListener('input', updateEditCounter);
    deleteButton.addEventListener('click', askToDelete);
    deleteCancel.addEventListener('click', () => deleteDialog.close());
    deleteConfirm.addEventListener('click', handleDelete);
    // Esc não fecha o modal no meio da exclusão
    deleteDialog.addEventListener('cancel', (event) => {
        if (deleteConfirm.disabled) event.preventDefault();
    });
    // Página aberta direto em #edit: não há nada escolhido para editar
    if (location.hash === '#edit') location.hash = '';
    window.addEventListener('hashchange', () => {
        if (location.hash === '#upload') {
            updateTodayLabel();
            updateTokenField();
            showStatus('');
        }
        // Ao sair da edição, para o vídeo da prévia
        if (location.hash !== '#edit') editPreview.replaceChildren();
    });

    if (window.Fancybox) {
        Fancybox.bind('[data-fancybox="gallery"]', {
            Hash: false,
            Toolbar: {
                display: {
                    left: ['infobar'],
                    middle: [],
                    right: ['download', 'slideshow', 'thumbs', 'close'],
                },
            },
        });
    }

    loadPhotos();
})();
