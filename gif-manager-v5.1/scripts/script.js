let currentFile = null;
let selectedGroup = null;
let isVideo = false;
let gifToMoveId = null;

const fileInput = document.getElementById('fileInput');
const nameInputContainer = document.getElementById('nameInputContainer');
const previewImg = document.getElementById('previewImg');
const previewVideo = document.getElementById('previewVideo');
const gifNameInput = document.getElementById('gifName');
const groupSelect = document.getElementById('groupSelect');
const newGroupName = document.getElementById('newGroupName');
const modal = document.getElementById('modal');
const modalImg = document.getElementById('modalImg');
const videoControls = document.getElementById('videoControls');
const gifQuality = document.getElementById('gifQuality');
const conversionStatus = document.getElementById('conversionStatus');
const moveModal = document.getElementById('moveModal');
const moveGroupSelect = document.getElementById('moveGroupSelect');
const gifNameToMove = document.getElementById('gifNameToMove');
// ⚠️ SOLUCIÓN: Declaramos uploadBox aquí junto a las otras variables del DOM
const uploadBox = document.querySelector('.upload-box');
// SOLUCIÓN: Boton con mas de un proceso
const saveButton = document.getElementById('saveButton'); 


// === IndexedDB Configuration ===
let db;
const DB_NAME = 'GifManagerDB';
const DB_VERSION = 1;
const GIF_STORE = 'gifs'; // keyPath: 'id'
const GROUP_STORE = 'groups'; // keyPath: 'name'

// Initialize DB immediately
initDB();

// ----------------------------------------------------
// CORE INDEXEDDB UTILITIES
// ----------------------------------------------------

function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
            db = event.target.result;
            // GIFs store
            if (!db.objectStoreNames.contains(GIF_STORE)) {
                db.createObjectStore(GIF_STORE, { keyPath: 'id' });
            }
            // Groups store
            if (!db.objectStoreNames.contains(GROUP_STORE)) {
                db.createObjectStore(GROUP_STORE, { keyPath: 'name' }); // name is the key
            }
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            db.onerror = (event) => {
                if (event.target.error.name === 'QuotaExceededError') {
                    alert('⚠️ Advertencia: Has alcanzado el límite de almacenamiento (IndexedDB).');
                }
            };
            resolve(db);
            // Inicia la aplicación solo cuando la DB está lista
            initializeApp(); 
        };

        request.onerror = (event) => {
            console.error("IndexedDB error:", event.target.errorCode);
            reject(event.target.errorCode);
        };
    });
}

// Obtener todos los ítems de un almacén (Promisified)
async function dbGetAll(storeName) {
    if (!db) await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readonly');
        const store = transaction.objectStore(storeName);
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => reject(event.target.error);
    });
}

// Insertar/Actualizar un ítem (Promisified)
async function dbPut(storeName, item) {
    if (!db) await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.put(item);

        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => {
            if (event.target.error.name === 'QuotaExceededError') {
                alert('⚠️ Espacio de almacenamiento lleno. El archivo es demasiado grande. Por favor, reduce la calidad o elimina datos.');
            }
            reject(event.target.error);
        };
    });
}

// Eliminar un ítem por clave (Promisified)
async function dbDelete(storeName, key) {
    if (!db) await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.delete(key);

        request.onsuccess = () => resolve(true);
        request.onerror = (event) => reject(event.target.error);
    });
}

// Limpiar un almacén (Promisified)
async function dbClear(storeName) {
    if (!db) await initDB();
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(storeName, 'readwrite');
        const store = transaction.objectStore(storeName);
        const request = store.clear();

        request.onsuccess = () => resolve(true);
        request.onerror = (event) => reject(event.target.error);
    });
}

// ----------------------------------------------------
// REFACTORIZACIÓN DE FUNCIONES DE DATOS
// ----------------------------------------------------

// Cargar GIFs (Async)
async function loadGifs() {
    return await dbGetAll(GIF_STORE);
}

// Cargar grupos (Async)
async function loadGroups() {
    const groupObjects = await dbGetAll(GROUP_STORE);
    // Convertir de [{ name: 'A' }, { name: 'B' }] a ['A', 'B'] para mantener la compatibilidad del resto del código
    return groupObjects.map(g => g.name); 
}

// ----------------------------------------------------
// REFACTORIZACIÓN DE UTILIDADES Y LÓGICA
// ----------------------------------------------------

// Actualizar selector de grupos (Async)
async function updateGroupSelect() {
    const groups = await loadGroups();
    groupSelect.innerHTML = '<option value="">Sin grupo</option>';
    moveGroupSelect.innerHTML = '<option value="">Sin grupo</option>';
    groups.forEach(group => {
        const option = document.createElement('option');
        option.value = group;
        option.textContent = group;
        groupSelect.appendChild(option);
        
        const option2 = document.createElement('option');
        option2.value = group;
        option2.textContent = group;
        moveGroupSelect.appendChild(option2);
    });
}

// Actualizar filtros de grupos (Async)
async function updateGroupFilters() {
    const groups = await loadGroups();
    const groupsFilter = document.getElementById('groupsFilter');
    
    groupsFilter.innerHTML = '';
    
    // Botón "Todos"
    const allChip = document.createElement('div');
    allChip.className = 'group-chip' + (selectedGroup === null ? ' active' : '');
    allChip.textContent = '📂 Todos';
    allChip.onclick = () => filterByGroup(null);
    groupsFilter.appendChild(allChip);

    // Botón "Sin grupo"
    const noGroupChip = document.createElement('div');
    noGroupChip.className = 'group-chip' + (selectedGroup === '' ? ' active' : '');
    noGroupChip.textContent = '📄 Sin grupo';
    noGroupChip.onclick = () => filterByGroup('');
    groupsFilter.appendChild(noGroupChip);
    
    // Chips de grupos
    groups.forEach(group => {
        const chip = document.createElement('div');
        // La llamada a deleteGroup debe ser asíncrona
        chip.className = 'group-chip' + (selectedGroup === group ? ' active' : '');
        chip.innerHTML = `📁 ${group} <span class="delete-group" onclick="event.stopPropagation(); deleteGroup('${group}')">×</span>`;
        chip.onclick = () => filterByGroup(group);
        groupsFilter.appendChild(chip);
    });
}

// Añadir nuevo grupo (Async)
async function addNewGroup() {
    const groupName = newGroupName.value.trim();
    if (!groupName) {
        alert('⚠️ Escribe un nombre para el grupo');
        return;
    }

    const groups = await loadGroups();
    if (groups.includes(groupName)) {
        alert('⚠️ Este grupo ya existe');
        return;
    }

    // Guardar en IndexedDB
    try {
        await dbPut(GROUP_STORE, { name: groupName });
    } catch (e) {
        console.error('Error saving group:', e);
        return;
    }
    
    await updateGroupSelect();
    await updateGroupFilters();
    
    groupSelect.value = groupName;
    newGroupName.value = '';
}

// Eliminar grupo (Async)
async function deleteGroup(groupName) {
    if (!confirm(`¿Eliminar el grupo "${groupName}"? Los GIFs quedarán sin grupo.`)) {
        return;
    }

    // 1. Eliminar grupo de la DB
    try {
        await dbDelete(GROUP_STORE, groupName);
    } catch (e) {
        console.error('Error al eliminar el grupo:', e);
        return;
    }
    
    // 2. Actualizar GIFs que tenían ese grupo
    let gifs = await loadGifs();
    let modifiedGifs = [];

    gifs = gifs.map(gif => {
        if (gif.group === groupName) {
            gif.group = '';
            modifiedGifs.push(gif); // Guardar los que se modificaron
        }
        return gif;
    });
    
    // 3. Guardar solo los GIFs modificados (uno a la vez)
    for (const gif of modifiedGifs) {
        await dbPut(GIF_STORE, gif);
    }

    await updateGroupSelect();
    await updateGroupFilters();
    await searchGifs();
}

// Filtrar por grupo (Async, para actualizar la vista)
function filterByGroup(group) {
    selectedGroup = group;
    // La función searchGifs es async y hace todo el trabajo
    updateGroupFilters();
    searchGifs();
}

// --- File Input & Drag and Drop ---

fileInput.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const isGif = file.type === 'image/gif';
    const isVideoFile = file.type.startsWith('video/');
    
    if (isGif || isVideoFile) {
        currentFile = file;
        isVideo = isVideoFile;
        
        const reader = new FileReader();
        reader.onload = function(event) {
            if (isGif) {
                previewImg.src = event.target.result;
                previewImg.style.display = 'block';
                previewVideo.style.display = 'none';
                videoControls.style.display = 'none';
            } else {
                previewVideo.src = event.target.result;
                previewVideo.style.display = 'block';
                previewImg.style.display = 'none';
                videoControls.style.display = 'block';
            }
            nameInputContainer.style.display = 'block';
            gifNameInput.focus();
        };
        reader.readAsDataURL(file);
    } else {
        alert('⚠️ Solo se permiten archivos GIF o videos (MP4, WEBM, MOV)');
    }
});

// Drag and drop
uploadBox.addEventListener('dragover', (e) => {
    e.preventDefault();
    uploadBox.style.background = '#e8ebff';
});

uploadBox.addEventListener('dragleave', () => {
    uploadBox.style.background = '#f8f9ff';
});

uploadBox.addEventListener('drop', (e) => {
    e.preventDefault();
    uploadBox.style.background = '#f8f9ff';
    const file = e.dataTransfer.files[0];
    if (!file) return;
    
    const isGif = file.type === 'image/gif';
    const isVideoFile = file.type.startsWith('video/');
    
    if (isGif || isVideoFile) {
        currentFile = file;
        isVideo = isVideoFile;
        
        const reader = new FileReader();
        reader.onload = function(event) {
            if (isGif) {
                previewImg.src = event.target.result;
                previewImg.style.display = 'block';
                previewVideo.style.display = 'none';
                videoControls.style.display = 'none';
            } else {
                previewVideo.src = event.target.result;
                previewVideo.style.display = 'block';
                previewImg.style.display = 'none';
                videoControls.style.display = 'block';
            }
            nameInputContainer.style.display = 'block';
            gifNameInput.focus();
        };
        reader.readAsDataURL(file);
    }
});

// ----------------------------------------------------
// REFACTORIZACIÓN DE FUNCIONES PRINCIPALES
// ----------------------------------------------------

// saveGif - No necesita ser async, pero llama a funciones async
function saveGif() {
    const name = gifNameInput.value.trim();
    if (!name) {
        alert('⚠️ Por favor, escribe un nombre para el GIF');
        return;
    }
    if (!currentFile) {
        alert('⚠️ Por favor, selecciona un archivo');
        return;
    }

    // 💡 PASO CLAVE: Deshabilitar el botón inmediatamente
    saveButton.disabled = true;
    saveButton.textContent = 'Guardando...';

    if (isVideo) {
        convertVideoToGif();
    } else {
        saveGifDirectly();
    }
}

// saveGifDirectly (Async)
async function saveGifDirectly() {
    const reader = new FileReader();
    reader.onload = async function(event) {
        const gif = {
            id: Date.now() + '-' + Math.random().toString(36).substr(2, 9),
            name: gifNameInput.value.trim(),
            group: groupSelect.value,
            data: event.target.result,
            date: new Date().toISOString()
        };
        
        try {
            // Guardar directamente el nuevo GIF
            await dbPut(GIF_STORE, gif); 
            
            // Éxito:
            const allGifs = await loadGifs(); // Recargar todos los GIFs
            displayGifs(allGifs);
            await updateStats();
            resetUploadForm();
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
            
        } catch (e) {
            console.error('Error al guardar GIF:', e);
        } finally {
            // 💡 REHABILITAR: Se ejecuta sin importar si hubo error o no
            saveButton.disabled = false;
            saveButton.textContent = 'Guardar GIF';
        }
    };
    reader.readAsDataURL(currentFile);
}

// convertVideoToGif (Async, solo se actualiza el final)
async function convertVideoToGif() {
    conversionStatus.style.display = 'block';
    conversionStatus.textContent = '⏳ Convirtiendo video a GIF...';
    
    try {
        const video = document.createElement('video');
        video.src = URL.createObjectURL(currentFile);
        video.muted = true;
        
        await new Promise((resolve) => {
            video.onloadedmetadata = resolve;
        });

        // Configuración según calidad
        const quality = gifQuality.value;
        let scale, fps, duration;
        
        switch(quality) {
            case 'low':
                scale = 0.5;
                fps = 10;
                duration = Math.min(video.duration, 3);
                break;
            case 'medium':
                scale = 0.7;
                fps = 15;
                duration = Math.min(video.duration, 5);
                break;
            case 'high':
                scale = 1;
                fps = 20;
                duration = Math.min(video.duration, 8);
                break;
        }

        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth * scale;
        canvas.height = video.videoHeight * scale;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        const frames = [];
        const frameInterval = 1 / fps;
        let currentTime = 0;

        // Capturar frames
        while (currentTime < duration) {
            video.currentTime = currentTime;
            await new Promise(resolve => {
                video.onseeked = resolve;
            });

            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            frames.push(canvas.toDataURL('image/png'));
            
            currentTime += frameInterval;
            conversionStatus.textContent = `⏳ Procesando: ${Math.round((currentTime / duration) * 100)}%`;
        }

        // Crear GIF
        conversionStatus.textContent = '✅ Generando GIF...';
        
        const gifData = await createAnimatedGif(frames, frameInterval * 1000);

        const gif = {
            id: Date.now() + '-' + Math.random().toString(36).substr(2, 9),
            name: gifNameInput.value.trim(),
            group: groupSelect.value,
            data: gifData,
            date: new Date().toISOString(),
            fromVideo: true
        };
        
        // REEMPLAZO DE saveGifsToStorage(gifs)
        await dbPut(GIF_STORE, gif); // Guardamos solo el nuevo GIF

        conversionStatus.textContent = '✅ ¡Video convertido a GIF exitosamente!';
        setTimeout(async () => {
            const allGifs = await loadGifs(); // Recargar de IndexedDB
            displayGifs(allGifs);
            await updateStats();
            resetUploadForm();
            window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
        }, 1500);

        URL.revokeObjectURL(video.src);
        
    } catch (error) {
        console.error('Error convirtiendo video:', error);
        conversionStatus.textContent = '❌ Error al convertir el video';
        conversionStatus.style.background = '#f8d7da';
        conversionStatus.style.color = '#721c24';

    } finally {
        // 💡 REHABILITAR: Se ejecuta sin importar si hubo error o éxito
        saveButton.disabled = false;
        saveButton.textContent = 'Guardar GIF';
    }
}

// createAnimatedGif (Se mantiene el async, solo se ajusta la ruta del worker si es necesario)
async function createAnimatedGif(frames, delay) {
    return new Promise(async (resolve, reject) => {
        
        // 1. Inicializa el objeto GIF
        const gif = new GIF({
            workerScript: 'scripts/gif.worker.js', 
            workers: 2, 
            quality: 10,
            // SOLUCIÓN PARA LA ADVERTENCIA:
            contextOptions: { willReadFrequently: true } 
        });

        // 2. Procesa y añade cada frame, esperando a que se cargue
        for (const frameDataUrl of frames) { 
            try {
                const img = new Image();
                img.src = frameDataUrl;

                await new Promise(loadResolve => {
                    img.onload = loadResolve;
                    img.onerror = () => reject(new Error("Error al cargar frame para GIF."));
                });

                gif.addFrame(img, { delay: delay, copy: true });

            } catch (error) {
                reject(error);
                return;
            }
        }
        
        // 3. Escucha el progreso y finalización
        gif.on('progress', function(p) {
            document.getElementById('conversionStatus').textContent = 
                `✅ Generando GIF... Codificando (${Math.round(p * 100)}%)`;
        });

        gif.on('finished', function(blob) {
            const reader = new FileReader();
            reader.onloadend = function() {
                resolve(reader.result);
            }
            reader.readAsDataURL(blob);
        });
        
        gif.on('error', function(err) {
            reject(new Error(`Fallo del codificador GIF: ${err.toString()}`));
        });

        // 4. Inicia el proceso de renderizado
        gif.render();
    });
}

function resetUploadForm() {
    gifNameInput.value = '';
    groupSelect.value = '';
    previewImg.style.display = 'none';
    previewVideo.style.display = 'none';
    videoControls.style.display = 'none';
    conversionStatus.style.display = 'none';
    conversionStatus.style.background = '#fff3cd';
    conversionStatus.style.color = '#856404';
    nameInputContainer.style.display = 'none';
    fileInput.value = '';
    currentFile = null;
    isVideo = false;
}

function displayGifs(gifsToDisplay) {
    const gallery = document.getElementById('gallery');
    const noResults = document.getElementById('noResults');
    
    gallery.innerHTML = '';
    
    if (gifsToDisplay.length === 0) {
        noResults.style.display = 'block';
    } else {
        noResults.style.display = 'none';
        
        // Mostrar más recientes primero
        const sortedGifs = [...gifsToDisplay].reverse();
        
        sortedGifs.forEach(gif => {
            const card = document.createElement('div');
            card.className = 'gif-card';
            card.innerHTML = `
                <img src="${gif.data}" alt="${gif.name}" onclick="openModal('${gif.data}')">
                <div class="gif-info">
                    <div class="gif-name">${gif.name}</div>
                    ${gif.group ? `<div class="gif-group">📁 ${gif.group}</div>` : ''}
                    <button class="move-btn" onclick="openMoveModal('${gif.id}', '${gif.name.replace(/'/g, "\\'")}', '${gif.group || ''}')">📁 Cambiar grupo</button>
                    <div class="gif-actions">
                        <button class="download-btn" onclick="downloadGif('${gif.id}')">📥</button>
                        <button class="delete-btn" onclick="deleteGif('${gif.id}')">🗑️</button>
                    </div>
                </div>
            `;
            gallery.appendChild(card);
        });
    }
}

// searchGifs (Async)
async function searchGifs() {
    const searchTerm = document.getElementById('searchBox').value.toLowerCase();
    let gifs = await loadGifs(); // Carga asíncrona
    
    // Filtrar por grupo si hay uno seleccionado
    if (selectedGroup !== null) {
        gifs = gifs.filter(gif => gif.group === selectedGroup);
    }
    
    // Filtrar por búsqueda
    const filteredGifs = gifs.filter(gif => 
        gif.name.toLowerCase().includes(searchTerm)
    );
    
    displayGifs(filteredGifs);
    await updateStats(filteredGifs.length); // Llama a función async
}

// deleteGif (Async)
async function deleteGif(id) {
    if (!confirm('¿Estás seguro de que quieres eliminar este GIF?')) {
        return;
    }
    
    try {
        await dbDelete(GIF_STORE, id); // Elimina de IndexedDB
        await searchGifs(); // Actualiza la vista
    } catch (e) {
        console.error('Error deleting GIF:', e);
    }
}

async function downloadGif(id) {
    const gifs = await loadGifs();
    const gif = gifs.find(g => g.id === id);
    
    if (gif) {
        const link = document.createElement('a');
        link.href = gif.data;
        link.download = `${gif.name}.gif`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

function openModal(src) {
    modalImg.src = src;
    modal.classList.add('active');
}

function closeModal() {
    modal.classList.remove('active');
}

function openMoveModal(gifId, gifName, currentGroup) {
    gifToMoveId = gifId;
    gifNameToMove.textContent = gifName;
    moveGroupSelect.value = currentGroup;
    moveModal.classList.add('active');
}

function closeMoveModal() {
    moveModal.classList.remove('active');
    gifToMoveId = null;
}

// confirmMoveGif (Async)
async function confirmMoveGif() {
    if (!gifToMoveId) return;

    let gifs = await loadGifs(); // Carga asíncrona
    const gifIndex = gifs.findIndex(g => g.id === gifToMoveId);
    
    if (gifIndex !== -1) {
        const newGroup = moveGroupSelect.value;
        const oldGroup = gifs[gifIndex].group;
        gifs[gifIndex].group = newGroup;
        
        try {
            // Guardar solo el GIF modificado en IndexedDB
            await dbPut(GIF_STORE, gifs[gifIndex]);
            
            // Éxito:
            closeMoveModal();
            // Mensaje de confirmación
            const fromText = oldGroup ? `"${oldGroup}"` : 'Sin grupo';
            const toText = newGroup ? `"${newGroup}"` : 'Sin grupo';
            
            // Actualizar vista
            await searchGifs(); 
            
            // Mostrar notificación temporal
            const notification = document.createElement('div');
            notification.style.cssText = `
                position: fixed;
                top: 20px;
                right: 20px;
                background: #10ac84;
                color: white;
                padding: 15px 25px;
                border-radius: 8px;
                box-shadow: 0 5px 15px rgba(0,0,0,0.3);
                z-index: 3000;
                font-weight: bold;
            `;
            notification.textContent = `✅ Movido de ${fromText} → ${toText}`;
            document.body.appendChild(notification);
            
            setTimeout(() => {
                notification.remove();
            }, 3000);
            
        } catch (e) {
            console.error('Error al mover GIF:', e);
        }
    }
}

// updateStats (Async)
async function updateStats(showing) {
    const stats = document.getElementById('stats');
    const total = (await loadGifs()).length; // Carga asíncrona
    
    if (showing !== undefined && showing !== total) {
        stats.textContent = `Mostrando ${showing} de ${total} GIFs`;
    } else {
        stats.textContent = `${total} GIF${total !== 1 ? 's' : ''} guardado${total !== 1 ? 's' : ''}`;
    }
}

// --- Event Listeners (No necesitan ser async, solo las funciones que llaman) ---

gifNameInput.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        saveGif();
    }
});

newGroupName.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        addNewGroup();
    }
});

document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        closeModal();
        closeMoveModal();
    }
});

// ----------------------------------------------------
// REFACTORIZACIÓN DE IMPORTACIÓN/EXPORTACIÓN
// ----------------------------------------------------

// Exportar todos los datos (Async)
async function exportData() {
    const gifs = await loadGifs(); // Carga asíncrona
    const groups = await loadGroups(); // Carga asíncrona
    
    if (gifs.length === 0) {
        alert('⚠️ No hay GIFs para exportar');
        return;
    }

    const backup = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        groups: groups,
        gifs: gifs,
        totalGifs: gifs.length
    };

    const dataStr = JSON.stringify(backup);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    const date = new Date().toISOString().split('T')[0];
    link.download = `gifs-backup-${date}.json`;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    alert(`✅ Backup exportado con éxito!\n\n📊 ${gifs.length} GIFs\n📁 ${groups.length} grupos`);
}

// Importar datos (Async)
function importData(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async function(e) { // **reader.onload AHORA ES ASYNC**
        
        const bulkSaveGifs = async (gifsToSave) => {
            await dbClear(GIF_STORE); 
            for (const gif of gifsToSave) {
                // Asegura que el ID exista para IndexedDB
                if (!gif.id) gif.id = Date.now() + '-' + Math.random().toString(36).substr(2, 9); 
                await dbPut(GIF_STORE, gif);
            }
        };

        const bulkSaveGroups = async (groupsToSave) => {
            await dbClear(GROUP_STORE); 
            for (const group of groupsToSave) {
                await dbPut(GROUP_STORE, { name: group }); // Guardar como objeto
            }
        };
        
        try {
            const backup = JSON.parse(e.target.result);
            
            if (!backup.gifs || !Array.isArray(backup.gifs)) {
                alert('❌ Archivo de backup inválido');
                return;
            }

            const currentGifs = await loadGifs(); // Carga asíncrona
            
            let message = `Se encontraron ${backup.gifs.length} GIFs en el backup.\n\n`;
            
            if (currentGifs.length > 0) {
                message += `Actualmente tienes ${currentGifs.length} GIFs guardados.\n\n`;
                message += '¿Cómo quieres importar?\n\n';
                message += 'OK = REEMPLAZAR todo (se borrará lo actual)\n';
                message += 'Cancelar = COMBINAR (se sumarán)';
                
                const replace = confirm(message);
                
                if (replace) {
                    await bulkSaveGifs(backup.gifs);
                    await bulkSaveGroups(backup.groups || []);
                } else {
                    // Combinar
                    const combined = [...currentGifs, ...backup.gifs];
                    await bulkSaveGifs(combined);
                    
                    const currentGroups = await loadGroups(); // Carga asíncrona
                    const combinedGroups = [...new Set([...currentGroups, ...(backup.groups || [])])];
                    await bulkSaveGroups(combinedGroups);
                }
            } else {
                // No hay datos actuales, importar directamente
                await bulkSaveGifs(backup.gifs);
                await bulkSaveGroups(backup.groups || []);
            }

            // Actualizar interfaz (Todo asíncrono)
            await updateGroupSelect();
            await updateGroupFilters();
            selectedGroup = null;
            await searchGifs();
            
            alert(`✅ Backup importado correctamente!\n\n📊 Total de GIFs: ${(await loadGifs()).length}`);
            
        } catch (error) {
            alert('❌ Error al importar el archivo:\n' + error.message);
        }
    };
    
    reader.readAsText(file);
    event.target.value = ''; // Reset input
}

// Función de inicialización final (se llama después de initDB)
function initializeApp() {
    (async () => {
        // Ejecutar las funciones iniciales de forma asíncrona
        await updateGroupSelect();
        await updateGroupFilters();
        await searchGifs(); // Esto carga GIFs, los muestra y actualiza las estadísticas
    })();
}
