
import {
    FilesetResolver,
    PoseLandmarker,
    HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/vision_bundle.mjs";

/* =========================================
   ARM SPAN PRO - ENGINE V2.1
========================================= */

const config = {
    maximumFileSize: 20 * 1024 * 1024,
    maximumImageDimension: 3000,
    markerSizeCm: 10,
    markerText: "ARMSPAN-PRO-CALIBRATION-10CM-V2",
    minimumHandScore: 0.45,
    minimumPoseVisibility: 0.45,

    visionWasmUrl:
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm",

    poseModelUrl:
        "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",

    handModelUrl:
        "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
};

/* =========================================
   DOM ELEMENTS
========================================= */

const elements = {
    imageInput: document.getElementById("imageInput"),
    uploadArea: document.getElementById("uploadArea"),
    previewContainer: document.getElementById("previewContainer"),
    canvas: document.getElementById("analysisCanvas"),

    removeImage: document.getElementById("removeImage"),
    resetSelection: document.getElementById("resetSelection"),

    statusMessage: document.getElementById("statusMessage"),
    calibrationStatus: document.getElementById("calibrationStatus"),

    detectMarkerButton: document.getElementById("detectMarkerButton"),
    printMarkerButton: document.getElementById("printMarkerButton"),

    analyzeButton: document.getElementById("analyzeButton"),
    analysisStatus: document.getElementById("analysisStatus"),

    loadingOverlay: document.getElementById("loadingOverlay"),
    loadingText: document.getElementById("loadingText"),

    poseModelStatus: document.getElementById("poseModelStatus"),
    handModelStatus: document.getElementById("handModelStatus"),

    armSpanResult: document.getElementById("armSpanResult"),
    resultStatus: document.getElementById("resultStatus"),

    leftFingerStatus: document.getElementById("leftFingerStatus"),
    rightFingerStatus: document.getElementById("rightFingerStatus"),

    horizontalScale: document.getElementById("horizontalScale"),
    verticalScale: document.getElementById("verticalScale"),

    detectionQuality: document.getElementById("detectionQuality"),

    qrMarker: document.getElementById("qrMarker")
};

const ctx = elements.canvas.getContext("2d", {
    willReadFrequently: true
});

/* =========================================
   APPLICATION STATE
========================================= */

const state = {
    image: null,
    imageUrl: null,

    poseLandmarker: null,
    handLandmarker: null,

    modelsReady: false,
    modelsLoading: false,
    isAnalyzing: false,

    marker: null,
    homography: null,

    leftFinger: null,
    rightFinger: null,

    poseLandmarks: null,
    handLandmarks: null,

    analysisComplete: false
};

/* =========================================
   GENERAL HELPERS
========================================= */

function setText(element, value) {
    if (element) {
        element.textContent = String(value);
    }
}

function setMarkerStatus(message, type = "") {
    setText(elements.calibrationStatus, message);

    elements.calibrationStatus.className = "marker-status";

    if (type) {
        elements.calibrationStatus.classList.add(type);
    }
}

function setMessage(message) {
    setText(elements.statusMessage, message);
}

function setAnalysisMessage(message) {
    setText(elements.analysisStatus, message);
}

function showLoading(active, message = "در حال پردازش...") {
    elements.loadingOverlay.hidden = !active;
    setText(elements.loadingText, message);
}

function distance(pointA, pointB) {
    return Math.hypot(
        pointA.x - pointB.x,
        pointA.y - pointB.y
    );
}

function resetResult() {
    state.leftFinger = null;
    state.rightFinger = null;

    state.poseLandmarks = null;
    state.handLandmarks = null;

    state.analysisComplete = false;

    setText(elements.armSpanResult, "---");
    setText(elements.leftFingerStatus, "تشخیص داده نشده");
    setText(elements.rightFingerStatus, "تشخیص داده نشده");

    setText(elements.horizontalScale, "---");
    setText(elements.verticalScale, "---");
    setText(elements.detectionQuality, "---");

    setText(
        elements.resultStatus,
        "هنوز اندازه‌گیری انجام نشده است."
    );
}

/* =========================================
   QR MARKER GENERATION
========================================= */

function generateMarker() {
    if (!elements.qrMarker) return;

    if (typeof window.QRCode !== "function") {
        setMarkerStatus(
            "کتابخانه ساخت QR بارگذاری نشده است. اینترنت را بررسی کن.",
            "error"
        );
        return;
    }

    elements.qrMarker.innerHTML = "";

    new window.QRCode(elements.qrMarker, {
        text: config.markerText,
        width: 600,
        height: 600,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.H
    });
}

/* =========================================
   PRINT MARKER
========================================= */

elements.printMarkerButton.addEventListener("click", () => {
    window.print();
});

/* =========================================
   IMAGE UPLOAD
========================================= */

elements.imageInput.addEventListener("change", event => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        setMessage("فقط تصاویر JPG، PNG و WEBP مجاز هستند.");
        elements.imageInput.value = "";
        return;
    }

    if (file.size > config.maximumFileSize) {
        setMessage("حجم تصویر نباید بیشتر از ۲۰ مگابایت باشد.");
        elements.imageInput.value = "";
        return;
    }

    loadImage(file);
});

/* =========================================
   LOAD IMAGE - FIXED
========================================= */

function loadImage(file) {
    clearCurrentImage();

    const objectUrl = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
        try {
            const maximumDimension = config.maximumImageDimension;

            const scale = Math.min(
                1,
                maximumDimension /
                Math.max(image.naturalWidth, image.naturalHeight)
            );

            const width = Math.round(
                image.naturalWidth * scale
            );

            const height = Math.round(
                image.naturalHeight * scale
            );

            state.image = image;
            state.imageUrl = objectUrl;

            elements.canvas.width = width;
            elements.canvas.height = height;

            state.marker = null;
            state.homography = null;

            resetResult();

            // نمایش کادر پیش‌نمایش
            elements.previewContainer.hidden = false;
            elements.uploadArea.hidden = true;

            // رسم تصویر
            ctx.clearRect(0, 0, width, height);

            ctx.drawImage(
                image,
                0,
                0,
                width,
                height
            );

            // فعال‌سازی دکمه‌ها
            elements.analyzeButton.disabled = false;
            elements.detectMarkerButton.disabled = false;

            setMessage("تصویر با موفقیت بارگذاری شد.");

            setAnalysisMessage(
                "تصویر آماده تحلیل است."
            );

            setMarkerStatus(
                "در حال بررسی نشانگر مرجع..."
            );

            // رسم مجدد پس از نمایش صفحه
            requestAnimationFrame(() => {
                drawCanvas();
            });

            // تشخیص خودکار نشانگر
            detectCalibrationMarker();

        } catch (error) {
            console.error("Image loading error:", error);

            setMessage(
                "خطا در نمایش تصویر: " + error.message
            );
        }
    };

    image.onerror = () => {
        URL.revokeObjectURL(objectUrl);

        setMessage(
            "تصویر باز نشد. لطفاً عکس دیگری انتخاب کن."
        );
    };

    image.src = objectUrl;
}

/* =========================================
   CLEAR CURRENT IMAGE
========================================= */

function clearCurrentImage() {
    if (state.imageUrl) {
        URL.revokeObjectURL(state.imageUrl);
    }

    state.imageUrl = null;
    state.image = null;

    state.marker = null;
    state.homography = null;

    resetResult();
}

/* =========================================
   REMOVE IMAGE
========================================= */

elements.removeImage.addEventListener("click", () => {
    clearCurrentImage();

    elements.canvas.width = 1;
    elements.canvas.height = 1;

    elements.previewContainer.hidden = true;
    elements.uploadArea.hidden = false;

    elements.imageInput.value = "";

    elements.analyzeButton.disabled = true;
    elements.detectMarkerButton.disabled = true;

    setMessage("تصویر حذف شد.");

    setMarkerStatus(
        "هنوز تصویری بارگذاری نشده است."
    );

    setAnalysisMessage(
        "ابتدا تصویر را بارگذاری کن."
    );
});

/* =========================================
   RESET RESULTS
========================================= */

elements.resetSelection.addEventListener("click", () => {
    state.marker = null;
    state.homography = null;

    resetResult();

    setMarkerStatus(
        "نتایج پاک شدند. نشانگر را دوباره تشخیص بده."
    );

    drawCanvas();
});

/* =========================================
   CANVAS DRAWING
========================================= */

function drawCanvas() {
    if (!state.image) return;

    ctx.clearRect(
        0,
        0,
        elements.canvas.width,
        elements.canvas.height
    );

    ctx.drawImage(
        state.image,
        0,
        0,
        elements.canvas.width,
        elements.canvas.height
    );

    if (state.marker) {
        drawMarkerCorners(state.marker.corners);
    }

    if (state.leftFinger) {
        drawPoint(state.leftFinger, "#ff5268", "L");
    }

    if (state.rightFinger) {
        drawPoint(state.rightFinger, "#16bd83", "R");
    }

    if (state.leftFinger && state.rightFinger) {
        ctx.beginPath();

        ctx.moveTo(
            state.leftFinger.x,
            state.leftFinger.y
        );

        ctx.lineTo(
            state.rightFinger.x,
            state.rightFinger.y
        );

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(
            2,
            elements.canvas.width / 500
        );

        ctx.setLineDash([9, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
    }
}

function drawPoint(point, color, label) {
    const radius = Math.max(
        7,
        elements.canvas.width / 180
    );

    ctx.beginPath();

    ctx.arc(
        point.x,
        point.y,
        radius,
        0,
        Math.PI * 2
    );

    ctx.fillStyle = color;
    ctx.fill();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.font = "bold 18px Arial";
    ctx.fillStyle = "#ffffff";

    ctx.fillText(
        label,
        point.x + radius + 5,
        point.y - radius
    );
}

function drawMarkerCorners(corners) {
    if (!corners || corners.length !== 4) return;

    ctx.beginPath();

    ctx.moveTo(
        corners[0].x,
        corners[0].y
    );

    for (let index = 1; index < corners.length; index++) {
        ctx.lineTo(
            corners[index].x,
            corners[index].y
        );
    }

    ctx.closePath();

    ctx.strokeStyle = "#ffc247";
    ctx.lineWidth = Math.max(
        3,
        elements.canvas.width / 500
    );

    ctx.stroke();

    corners.forEach((point, index) => {
        ctx.beginPath();

        ctx.arc(
            point.x,
            point.y,
            Math.max(5, elements.canvas.width / 250),
            0,
            Math.PI * 2
        );

        ctx.fillStyle = "#ffc247";
        ctx.fill();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = "#111827";
        ctx.font = "bold 13px Arial";

        ctx.fillText(
            String(index + 1),
            point.x + 7,
            point.y - 7
        );
    });
}

/* =========================================
   AUTOMATIC MARKER DETECTION
========================================= */

elements.detectMarkerButton.addEventListener(
    "click",
    detectCalibrationMarker
);

async function detectCalibrationMarker() {
    if (!state.image) {
        setMarkerStatus(
            "ابتدا یک تصویر بارگذاری کن.",
            "error"
        );
        return;
    }

    if (typeof window.jsQR !== "function") {
        setMarkerStatus(
            "کتابخانه تشخیص QR بارگذاری نشده است.",
            "error"
        );
        return;
    }

    try {
        setMarkerStatus("در حال جست‌وجوی نشانگر...");

        const imageData = ctx.getImageData(
            0,
            0,
            elements.canvas.width,
            elements.canvas.height
        );

        const result = window.jsQR(
            imageData.data,
            imageData.width,
            imageData.height,
            {
                inversionAttempts: "attemptBoth"
            }
        );

        if (!result) {
            state.marker = null;
            state.homography = null;

            setMarkerStatus(
                "نشانگر QR در تصویر پیدا نشد.",
                "error"
            );

            drawCanvas();
            return;
        }

        if (result.data !== config.markerText) {
            state.marker = null;
            state.homography = null;

            setMarkerStatus(
                "این QR نشانگر معتبر ArmSpan Pro نیست.",
                "error"
            );

            drawCanvas();
            return;
        }

        const location = result.location;

        const corners = [
            location.topLeftCorner,
            location.topRightCorner,
            location.bottomRightCorner,
            location.bottomLeftCorner
        ].map(point => ({
            x: point.x,
            y: point.y
        }));

        if (!validateMarkerCorners(corners)) {
            throw new Error(
                "کیفیت گوشه‌های نشانگر کافی نیست."
            );
        }

        const homography = createImageToPlaneHomography(
            corners,
            config.markerSizeCm
        );

        if (!homography) {
            throw new Error(
                "محاسبه تبدیل هندسی ناموفق بود."
            );
        }

        state.marker = {
            corners,
            data: result.data
        };

        state.homography = homography;

        setText(
            elements.horizontalScale,
            estimateHorizontalScale(corners).toFixed(2) + " px/cm"
        );

        setText(
            elements.verticalScale,
            estimateVerticalScale(corners).toFixed(2) + " px/cm"
        );

        setMarkerStatus(
            "نشانگر مرجع با موفقیت شناسایی شد.",
            "ready"
        );

        drawCanvas();

        if (state.leftFinger && state.rightFinger) {
            updateMeasurement();
        }

    } catch (error) {
        state.marker = null;
        state.homography = null;

        setMarkerStatus(
            error.message || "خطا در تشخیص نشانگر.",
            "error"
        );

        drawCanvas();
    }
}

/* =========================================
   MARKER VALIDATION
========================================= */

function validateMarkerCorners(corners) {
    if (corners.length !== 4) return false;

    const widthTop = distance(corners[0], corners[1]);
    const widthBottom = distance(corners[3], corners[2]);

    const heightLeft = distance(corners[0], corners[3]);
    const heightRight = distance(corners[1], corners[2]);

    const minimumSide = Math.min(
        widthTop,
        widthBottom,
        heightLeft,
        heightRight
    );

    const maximumSide = Math.max(
        widthTop,
        widthBottom,
        heightLeft,
        heightRight
    );

    if (minimumSide < 35) return false;

    if (maximumSide / minimumSide > 3.5) return false;

    return polygonArea(corners) > 1500;
}

function polygonArea(points) {
    let area = 0;

    for (let index = 0; index < points.length; index++) {
        const next = (index + 1) % points.length;

        area +=
            points[index].x * points[next].y -
            points[next].x * points[index].y;
    }

    return Math.abs(area) / 2;
}

function estimateHorizontalScale(corners) {
    const top = distance(corners[0], corners[1]);
    const bottom = distance(corners[3], corners[2]);

    return (top + bottom) / (2 * config.markerSizeCm);
}

function estimateVerticalScale(corners) {
    const left = distance(corners[0], corners[3]);
    const right = distance(corners[1], corners[2]);

    return (left + right) / (2 * config.markerSizeCm);
}

/* =========================================
   HOMOGRAPHY CALCULATION
========================================= */

function solveLinearSystem(matrix, vector) {
    const size = vector.length;

    const augmented = matrix.map((row, index) => [
        ...row,
        vector[index]
    ]);

    for (let column = 0; column < size; column++) {
        let pivot = column;

        for (let row = column + 1; row < size; row++) {
            if (
                Math.abs(augmented[row][column]) >
                Math.abs(augmented[pivot][column])
            ) {
                pivot = row;
            }
        }

        if (Math.abs(augmented[pivot][column]) < 1e-10) {
            return null;
        }

        [
            augmented[column],
            augmented[pivot]
        ] = [
            augmented[pivot],
            augmented[column]
        ];

        const divisor = augmented[column][column];

        for (let index = column; index <= size; index++) {
            augmented[column][index] /= divisor;
        }

        for (let row = 0; row < size; row++) {
            if (row === column) continue;

            const factor = augmented[row][column];

            for (let index = column; index <= size; index++) {
                augmented[row][index] -=
                    factor * augmented[column][index];
            }
        }
    }

    return augmented.map(row => row[size]);
}

function createImageToPlaneHomography(corners, sizeCm) {
    const targetPoints = [
        { x: 0, y: 0 },
        { x: sizeCm, y: 0 },
        { x: sizeCm, y: sizeCm },
        { x: 0, y: sizeCm }
    ];

    const matrix = [];
    const vector = [];

    for (let index = 0; index < 4; index++) {
        const source = corners[index];
        const target = targetPoints[index];

        const x = source.x;
        const y = source.y;

        const u = target.x;
        const v = target.y;

        matrix.push([
            x, y, 1,
            0, 0, 0,
            -u * x, -u * y
        ]);

        vector.push(u);

        matrix.push([
            0, 0, 0,
            x, y, 1,
            -v * x, -v * y
        ]);

        vector.push(v);
    }

    const solution = solveLinearSystem(matrix, vector);

    if (!solution) return null;

    return [
        ...solution,
        1
    ];
}

function transformPoint(point, homography) {
    const [
        h1, h2, h3,
        h4, h5, h6,
        h7, h8, h9
    ] = homography;

    const denominator =
        h7 * point.x +
        h8 * point.y +
        h9;

    if (Math.abs(denominator) < 1e-10) {
        return null;
    }

    const x =
        (h1 * point.x + h2 * point.y + h3) /
        denominator;

    const y =
        (h4 * point.x + h5 * point.y + h6) /
        denominator;

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        return null;
    }

    return { x, y };
}

/* =========================================
   MEDIAPIPE MODEL INITIALIZATION
========================================= */

async function initializeModels() {
    if (state.modelsReady) return;

    if (state.modelsLoading) {
        throw new Error(
            "مدل‌ها در حال بارگذاری هستند."
        );
    }

    state.modelsLoading = true;

    try {
        showLoading(
            true,
            "در حال بارگذاری مدل‌های هوش مصنوعی..."
        );

        const vision = await FilesetResolver.forVisionTasks(
            config.visionWasmUrl
        );

        state.poseLandmarker =
            await PoseLandmarker.createFromOptions(
                vision,
                {
                    baseOptions: {
                        modelAssetPath: config.poseModelUrl,
                        delegate: "CPU"
                    },

                    runningMode: "IMAGE",
                    numPoses: 1
                }
            );

        setText(
            elements.poseModelStatus,
            "آماده"
        );

        state.handLandmarker =
            await HandLandmarker.createFromOptions(
                vision,
                {
                    baseOptions: {
                        modelAssetPath: config.handModelUrl,
                        delegate: "CPU"
                    },

                    runningMode: "IMAGE",
                    numHands: 2,

                    minHandDetectionConfidence:
                        config.minimumHandScore,

                    minHandPresenceConfidence:
                        config.minimumHandScore,

                    minTrackingConfidence:
                        config.minimumHandScore
                }
            );

        setText(
            elements.handModelStatus,
            "آماده"
        );

        state.modelsReady = true;

    } catch (error) {
        setText(elements.poseModelStatus, "خطا");
        setText(elements.handModelStatus, "خطا");

        throw error;

    } finally {
        state.modelsLoading = false;
        showLoading(false);
    }
}

/* =========================================
   IMAGE ANALYSIS
========================================= */

elements.analyzeButton.addEventListener(
    "click",
    analyzeImage
);

async function analyzeImage() {
    if (!state.image || state.isAnalyzing) return;

    state.isAnalyzing = true;

    elements.analyzeButton.disabled = true;

    resetResult();

    try {
        await initializeModels();

        showLoading(
            true,
            "در حال تحلیل بدن و دست‌ها..."
        );

        setAnalysisMessage(
            "در حال تشخیص نقاط بدن و انگشتان..."
        );

        const poseResult =
            state.poseLandmarker.detect(state.image);

        const handResult =
            state.handLandmarker.detect(state.image);

        const pose = poseResult.landmarks?.[0];

        const hands = handResult.landmarks || [];

        const handedness = handResult.handednesses || [];

        if (!pose) {
            throw new Error(
                "بدن در تصویر شناسایی نشد."
            );
        }

        const leftWrist = pose[15];
        const rightWrist = pose[16];

        if (
            !leftWrist ||
            !rightWrist ||
            (leftWrist.visibility ?? 0) < config.minimumPoseVisibility ||
            (rightWrist.visibility ?? 0) < config.minimumPoseVisibility
        ) {
            throw new Error(
                "مچ هر دو دست به‌وضوح تشخیص داده نشد."
            );
        }

        if (hands.length !== 2) {
            throw new Error(
                "هر دو دست باید در تصویر قابل تشخیص باشند."
            );
        }

        const candidates = hands.map((landmarks, index) => {
            if (!landmarks || landmarks.length < 13) {
                return null;
            }

            const wrist = landmarks[0];
            const middleTip = landmarks[12];

            const score =
                handedness[index]?.[0]?.score ?? 0;

            if (score < config.minimumHandScore) {
                return null;
            }

            return {
                wrist: {
                    x: wrist.x * elements.canvas.width,
                    y: wrist.y * elements.canvas.height
                },

                tip: {
                    x: middleTip.x * elements.canvas.width,
                    y: middleTip.y * elements.canvas.height
                },

                score
            };
        }).filter(Boolean);

        if (candidates.length !== 2) {
            throw new Error(
                "اطمینان تشخیص دست‌ها کافی نیست."
            );
        }

        const poseWrists = [
            {
                x: leftWrist.x * elements.canvas.width,
                y: leftWrist.y * elements.canvas.height
            },
            {
                x: rightWrist.x * elements.canvas.width,
                y: rightWrist.y * elements.canvas.height
            }
        ];

        const assignmentA =
            distance(candidates[0].wrist, poseWrists[0]) +
            distance(candidates[1].wrist, poseWrists[1]);

        const assignmentB =
            distance(candidates[0].wrist, poseWrists[1]) +
            distance(candidates[1].wrist, poseWrists[0]);

        const bestAssignment = Math.min(
            assignmentA,
            assignmentB
        );

        const imageDiagonal = Math.hypot(
            elements.canvas.width,
            elements.canvas.height
        );

        if (bestAssignment / imageDiagonal > 0.32) {
            throw new Error(
                "موقعیت دست‌ها با نقاط مچ بدن هماهنگی کافی ندارد."
            );
        }

        const ordered = [...candidates].sort(
            (a, b) => a.tip.x - b.tip.x
        );

        state.leftFinger = ordered[0].tip;
        state.rightFinger = ordered[1].tip;

        state.poseLandmarks = pose;
        state.handLandmarks = hands;

        state.analysisComplete = true;

        setText(
            elements.leftFingerStatus,
            "تشخیص شد — سمت چپ تصویر"
        );

        setText(
            elements.rightFingerStatus,
            "تشخیص شد — سمت راست تصویر"
        );

        drawCanvas();

        if (!state.homography) {
            setText(
                elements.resultStatus,
                "انگشت‌ها تشخیص داده شدند؛ مقیاس واقعی هنوز مشخص نیست."
            );

            setText(
                elements.detectionQuality,
                "تشخیص نقاط انجام شد"
            );

            setAnalysisMessage(
                "برای محاسبه سانتی‌متری، نشانگر مرجع باید در عکس دیده شود."
            );

            return;
        }

        updateMeasurement();

        setAnalysisMessage(
            "تحلیل تصویر انجام شد."
        );

    } catch (error) {
        resetResult();

        console.error("Analysis error:", error);

        setAnalysisMessage(
            error.message || "خطای ناشناخته در تحلیل تصویر."
        );

    } finally {
        state.isAnalyzing = false;

        elements.analyzeButton.disabled = false;

        showLoading(false);
    }
}

/* =========================================
   FINAL MEASUREMENT
========================================= */

function updateMeasurement() {
    if (
        !state.leftFinger ||
        !state.rightFinger ||
        !state.homography
    ) {
        return;
    }

    const leftPhysical = transformPoint(
        state.leftFinger,
        state.homography
    );

    const rightPhysical = transformPoint(
        state.rightFinger,
        state.homography
    );

    if (!leftPhysical || !rightPhysical) {
        setText(
            elements.resultStatus,
            "تبدیل هندسی نقاط ناموفق بود."
        );
        return;
    }

    const deltaX =
        rightPhysical.x - leftPhysical.x;

    const deltaY =
        rightPhysical.y - leftPhysical.y;

    const armSpan = Math.hypot(
        deltaX,
        deltaY
    );

    if (
        !Number.isFinite(armSpan) ||
        armSpan <= 0 ||
        armSpan > 400
    ) {
        setText(elements.armSpanResult, "---");

        setText(
            elements.resultStatus,
            "نتیجه خارج از محدوده قابل قبول است."
        );

        return;
    }

    setText(
        elements.armSpanResult,
        armSpan.toFixed(2)
    );

    setText(
        elements.resultStatus,
        "فاصله دوبعدی محاسبه شد؛ هم‌صفحه بودن نقاط ضروری است."
    );

    setText(
        elements.detectionQuality,
        "دو دست شناسایی شدند؛ خطای فیزیکی مستقل اندازه‌گیری نشده است."
    );

    drawCanvas();
}

/* =========================================
   START APPLICATION
========================================= */

function initializeApplication() {
    elements.analyzeButton.disabled = true;
    elements.detectMarkerButton.disabled = true;

    elements.previewContainer.hidden = true;
    elements.uploadArea.hidden = false;

    generateMarker();

    setMarkerStatus(
        "نشانگر را چاپ کن و در تصویر قرار بده."
    );

    setMessage(
        "منتظر انتخاب تصویر"
    );

    setAnalysisMessage(
        "ابتدا تصویر را بارگذاری کن."
    );

    console.log(
        "ArmSpan Pro V2.1 initialized successfully."
    );
}

initializeApplication();
