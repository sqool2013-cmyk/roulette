import './localization';
import { Roulette } from './roulette';
import options from './options';
import { registerServiceWorker } from './registerServiceWorker';
import { initializeApp } from 'firebase/app';
import { getDatabase, ref, push, set, child, get } from 'firebase/database';

registerServiceWorker();

const roulette = new Roulette();
// eslint-disable-next-line
(window as any).roulette = roulette;
// eslint-disable-next-line
(window as any).options = options;

// Firebase & Classroom Logic
let db: any = null;
let app: any = null;

// Load Config
const savedConfig = localStorage.getItem('firebase_config');
if (savedConfig) {
    try {
        const config = JSON.parse(savedConfig);
        initFirebase(config);
    } catch (e) {
        showConfigModal();
    }
} else {
    showConfigModal();
}

function showConfigModal() {
    const modal = document.getElementById('firebase-config-modal');
    if (modal) modal.style.display = 'flex';
}

function hideConfigModal() {
    const modal = document.getElementById('firebase-config-modal');
    if (modal) modal.style.display = 'none';
}

function initFirebase(config: any) {
    try {
        app = initializeApp(config);
        db = getDatabase(app);
        hideConfigModal();
        // eslint-disable-next-line
        console.log("Firebase initialized");
    } catch (e) {
        alert("Firebase initialization failed. Please check your config.");
        showConfigModal();
    }
}

document.getElementById('btnSaveConfig')?.addEventListener('click', () => {
    const config = {
        apiKey: (document.getElementById('fb_apiKey') as HTMLInputElement).value,
        authDomain: (document.getElementById('fb_authDomain') as HTMLInputElement).value,
        databaseURL: (document.getElementById('fb_databaseURL') as HTMLInputElement).value,
        projectId: (document.getElementById('fb_projectId') as HTMLInputElement).value,
        storageBucket: (document.getElementById('fb_storageBucket') as HTMLInputElement).value,
        messagingSenderId: (document.getElementById('fb_messagingSenderId') as HTMLInputElement).value,
        appId: (document.getElementById('fb_appId') as HTMLInputElement).value
    };

    if (config.apiKey && config.databaseURL) {
        localStorage.setItem('firebase_config', JSON.stringify(config));
        initFirebase(config);
    } else {
        alert("Please fill in at least API Key and Database URL");
    }
});


// Logic to record winner
roulette.addEventListener('goal', (e: any) => {
    const winnerName = e.detail.winner;
    recordWinner(winnerName);
});

function recordWinner(name: string) {
    if (!db) return;

    // Timestamp in KST (UTC+9)
    const now = new Date();
    const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDate = new Date(utc + kstOffset);

    const timestamp = kstDate.toISOString().replace('T', ' ').substring(0, 19);

    const record = {
        studentName: name,
        timestamp: timestamp,
        result: 'WIN'
    };

    const newPostKey = push(child(ref(db), 'winners')).key;
    set(ref(db, 'winners/' + newPostKey), record);

    // Update Play Count (using localStorage for simplicity as planned, or Firebase?)
    // Requirement says: "Include a feature to limit usage time or play count per student."
    // Let's use localStorage to track play count per student name to be robust offline-ish,
    // but also we could check Firebase if we wanted. For "Classroom Mode", localStorage on the teacher's PC is likely sufficient.

    let playCounts = JSON.parse(localStorage.getItem('student_play_counts') || '{}');
    if (!playCounts[name]) playCounts[name] = 0;
    playCounts[name]++;
    localStorage.setItem('student_play_counts', JSON.stringify(playCounts));
}

// Intercept Start to check limits
const originalStart = roulette.start.bind(roulette);
roulette.start = () => {
    const maxPlays = parseInt((document.getElementById('in_maxPlays') as HTMLInputElement)?.value || '3');
    const playCounts = JSON.parse(localStorage.getItem('student_play_counts') || '{}');

    // Get current names from input
    const namesInput = (document.getElementById('in_names') as HTMLTextAreaElement)?.value || '';
    const currentNames = namesInput.split(/[,\r\n]/g).map(v => v.trim()).filter(v => !!v).map(v => {
        // Parse name to remove weight/count if present for checking
        // Assuming weight/count syntax like "Name*3" or "Name/2"
        const nameMatch = /^\s*([^\/*]+)?/.exec(v);
        return nameMatch ? nameMatch[1].trim() : v;
    });

    const exceededStudents: string[] = [];
    currentNames.forEach(name => {
        if ((playCounts[name] || 0) >= maxPlays) {
            exceededStudents.push(name);
        }
    });

    if (exceededStudents.length > 0) {
        // Remove duplicates
        const uniqueExceeded = [...new Set(exceededStudents)];
        alert(`다음 학생들은 최대 플레이 횟수(${maxPlays}회)를 초과하여 참여할 수 없습니다:\n${uniqueExceeded.join(', ')}`);
        return; // Block start
    }

    originalStart();
};
