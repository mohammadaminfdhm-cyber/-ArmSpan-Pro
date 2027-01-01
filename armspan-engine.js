
// ======================================
// ArmSpan Pro - Main Application Engine
// ======================================

// دریافت عناصر صفحه
const imageInput = document.getElementById("imageInput");
const uploadArea = document.getElementById("uploadArea");
const previewContainer = document.getElementById("previewContainer");
const previewImage = document.getElementById("previewImage");
const removeImageButton = document.getElementById("removeImage");
const statusMessage = document.getElementById("statusMessage");
const calibrationStatus = document.getElementById("calibrationStatus");
const armSpanResult = document.getElementById("armSpanResult");
const resultStatus = document.getElementById("resultStatus");

// تنظیمات اولیه
const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp"
];

const maximumFileSize = 20 * 1024 * 1024;

let currentImageUrl = null;
let currentImageFile = null;

// ======================================
// انتخاب تصویر
// ======================================

imageInput.addEventListener("change", handleImageSelection);

function handleImageSelection(event) {
    const file = event.target.files[0];

    if (!file) {
        return;
    }

    // بررسی فرمت تصویر
    if (!allowedTypes.includes(file.type)) {
        showMessage("فرمت تصویر معتبر نیست. JPG، PNG یا WEBP انتخاب کنید.");
        imageInput.value = "";
        return;
    }

    // بررسی حجم تصویر
    if (file.size > maximumFileSize) {
        showMessage("حجم تصویر نباید بیشتر از ۲۰ مگابایت باشد.");
        imageInput.value = "";
        return;
    }

    loadImage(file);
}

// ======================================
// بارگذاری و نمایش تصویر
// ======================================

function loadImage(file) {

    clearCurrentImage();

    currentImageFile = file;
    currentImageUrl = URL.createObjectURL(file);

    previewImage.onload = function () {

        uploadArea.hidden = true;
        previewContainer.hidden = false;

        showMessage("تصویر با موفقیت بارگذاری شد.");

        calibrationStatus.textContent =
            "تصویر آماده ورود به مرحله کالیبراسیون است.";

        resultStatus.textContent =
            "برای اندازه‌گیری، ابتدا کالیبراسیون و تشخیص نقاط لازم است.";

        armSpanResult.textContent = "---";
    };

    previewImage.onerror = function () {

        clearCurrentImage();

        showMessage("خطا در بارگذاری تصویر. دوباره امتحان کنید.");

    };

    previewImage.src = currentImageUrl;
}

// ======================================
// حذف تصویر
// ======================================

removeImageButton.addEventListener("click", function () {

    clearCurrentImage();

    imageInput.value = "";

    uploadArea.hidden = false;
    previewContainer.hidden = true;

    showMessage("تصویر حذف شد.");

    calibrationStatus.textContent = "در انتظار تصویر";

    armSpanResult.textContent = "---";

    resultStatus.textContent =
        "ابتدا تصویر خود را بارگذاری کنید.";

});

// ======================================
// پاک‌سازی اطلاعات تصویر
// ======================================

function clearCurrentImage() {

    previewImage.onload = null;
    previewImage.onerror = null;

    previewImage.removeAttribute("src");

    if (currentImageUrl) {
        URL.revokeObjectURL(currentImageUrl);
        currentImageUrl = null;
    }

    currentImageFile = null;
}

// ======================================
// نمایش پیام
// ======================================

function showMessage(message) {
    statusMessage.textContent = message;
}

// ======================================
// جلوگیری از رفتار پیش‌فرض
// ======================================

uploadArea.addEventListener("dragover", function (event) {
    event.preventDefault();
});

uploadArea.addEventListener("drop", function (event) {

    event.preventDefault();

    const file = event.dataTransfer.files[0];

    if (!file) {
        return;
    }

    loadDroppedImage(file);

});

function loadDroppedImage(file) {

    if (!allowedTypes.includes(file.type)) {
        showMessage("فرمت تصویر معتبر نیست.");
        return;
    }

    if (file.size > maximumFileSize) {
        showMessage("حجم تصویر بیشتر از حد مجاز است.");
        return;
    }

    imageInput.value = "";

    loadImage(file);

}

// ======================================
// پایان نسخه اولیه موتور
// ======================================

console.log("ArmSpan Pro Engine initialized successfully.");