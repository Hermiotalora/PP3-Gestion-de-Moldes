export default class CanvasController {
    constructor(viewInstance, modelInstance, onDeleteMoldCallback = null) {
        this.view = viewInstance;
        this.model = modelInstance;
        this.onDeleteMoldCallback = onDeleteMoldCallback;

        this.ctx = null;
        this.canvas = null;
        this.zoom = 100;
        this.selectedObject = null;
        this.isDragging = false;
        this.dragOffset = { x: 0, y: 0 };
    }

    cmToPx(valueCm) {
        const CM_TO_PX = 37.7952755906;
        return valueCm * CM_TO_PX;
    }

    init() {
        console.log("CanvasController initialized");

        this.canvas = this.view.getCanvas();
        this.ctx = this.view.getCanvasContext();
        this.model.onImageLoaded = () => this.redraw();

        this.setupCanvas();
        this.loadMolds();
        this.setupCanvasInteraction();
    }

    release() {
        console.log("CanvasController released");
    }

    getZoomScale() {
        return Math.max(0.1, this.zoom / 100);
    }

    setupCanvas() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;

        window.addEventListener("resize", () => this.handleWindowResize());
    }

    handleWindowResize() {
        const container = this.canvas.parentElement;
        this.canvas.width = container.clientWidth;
        this.canvas.height = container.clientHeight;
        this.redraw();
    }

    async loadMolds() {
        const molds = await this.model.getMolds();
        this.view.renderMoldsPalette(molds);
    }

    setupCanvasInteraction() {
        this.canvas.addEventListener("dragover", (e) => this.handleDragOver(e));
        this.canvas.addEventListener("drop", (e) => this.handleDrop(e));
        this.canvas.addEventListener("mousemove", (e) => this.handleMouseMove(e));
        this.canvas.addEventListener("mousedown", (e) => this.handleMouseDown(e));
        this.canvas.addEventListener("mouseup", (e) => this.handleMouseUp(e));
        this.canvas.addEventListener("mouseleave", (e) => this.handleMouseLeave(e));
    }

    handleDragOver(e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
    }

    handleDrop(e) {
        e.preventDefault();

        const moldId = e.dataTransfer.getData("moldId");
        if (!moldId) return;

        const pos = this.getMousePos(e);
        this.model.addObjectToCanvas(moldId, pos.x, pos.y);
        this.redraw();
    }

    handleMouseDown(e) {
        const pos = this.getMousePos(e);
        const obj = this.getObjectAtPos(pos.x, pos.y);

        if (obj) {
            this.selectedObject = obj;
            this.isDragging = true;
            this.dragOffset.x = pos.x - obj.x;
            this.dragOffset.y = pos.y - obj.y;
            this.view.showProperties(obj);
        }

        this.redraw();
    }

    handleMouseMove(e) {
        const pos = this.getMousePos(e);

        if (this.isDragging && this.selectedObject) {
            this.selectedObject.x = pos.x - this.dragOffset.x;
            this.selectedObject.y = pos.y - this.dragOffset.y;
            this.redraw();
            return;
        }

        const obj = this.getObjectAtPos(pos.x, pos.y);
        this.canvas.style.cursor = obj ? "grab" : "crosshair";
    }

    handleMouseUp(e) {
        this.isDragging = false;
    }

    handleMouseLeave(e) {
        this.isDragging = false;
    }

    onCanvasClick(e) {
        const pos = this.getMousePos(e);
        const obj = this.getObjectAtPos(pos.x, pos.y);

        if (obj) {
            this.selectedObject = obj;
            this.view.showProperties(obj);
        } else {
            this.selectedObject = null;
            this.view.clearProperties();
        }

        this.redraw();
    }

    onCanvasContextMenu(e) {
        e.preventDefault();

        const pos = this.getMousePos(e);
        const obj = this.getObjectAtPos(pos.x, pos.y);

        if (obj) {
            this.model.removeObjectFromCanvas(obj.id);
            this.selectedObject = null;
            this.view.clearProperties();
            this.redraw();
        }
    }

    getMousePos(e) {
        const rect = this.canvas.getBoundingClientRect();
        const scale = this.getZoomScale();
        return {
            x: (e.clientX - rect.left) / scale,
            y: (e.clientY - rect.top) / scale
        };
    }

    getObjectAtPos(x, y) {
        const objects = this.model.getCanvasObjects();

        for (let i = objects.length - 1; i >= 0; i--) {
            const obj = objects[i];
            const w = this.cmToPx(obj.width) * obj.scale;
            const h = this.cmToPx(obj.height) * obj.scale;

            if (x >= obj.x && x <= obj.x + w && y >= obj.y && y <= obj.y + h) {
                return obj;
            }
        }

        return null;
    }

    redraw() {
        const scale = this.getZoomScale();

        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        this.ctx.setTransform(this.view.devicePixelRatio, 0, 0, this.view.devicePixelRatio, 0, 0);
        this.view.drawGrid();

        this.ctx.setTransform(this.view.devicePixelRatio * scale, 0, 0, this.view.devicePixelRatio * scale, 0, 0);
        this.ctx.save();

        const objects = this.model.getCanvasObjects();

        objects.forEach((obj) => {
            this.drawObject(obj, obj === this.selectedObject);
        });

        this.ctx.restore();
    }

    drawObject(obj, isSelected) {
        this.ctx.save();

        const widthPx = this.cmToPx(obj.width);
        const heightPx = this.cmToPx(obj.height);

        this.ctx.translate(obj.x + (widthPx * obj.scale) / 2, obj.y + (heightPx * obj.scale) / 2);
        this.ctx.rotate((obj.rotation * Math.PI) / 180);
        this.ctx.scale(obj.scale, obj.scale);

        if (obj.svgImage) {
            this.drawSVG(obj, -widthPx / 2, -heightPx / 2, widthPx, heightPx);
        } else {
            this.drawPlaceholder(obj, -widthPx / 2, -heightPx / 2, widthPx, heightPx);
        }

        if (isSelected) {
            this.drawSelectionBox(obj, -widthPx / 2, -heightPx / 2, widthPx, heightPx);
        }

        this.ctx.restore();
    }

    drawSVG(obj, x, y, width, height) {
        if (!obj.svgImage) return;

        this.ctx.drawImage(obj.svgImage, x, y, width, height);
    }

    drawPlaceholder(obj, x, y, width, height) {
        this.ctx.fillStyle = "#e8f4f8";
        this.ctx.fillRect(x, y, width, height);

        this.ctx.strokeStyle = "#007BFF";
        this.ctx.lineWidth = 2;
        this.ctx.strokeRect(x, y, width, height);

        this.ctx.fillStyle = "#007BFF";
        this.ctx.font = "12px Arial";
        this.ctx.textAlign = "center";
        this.ctx.textBaseline = "middle";
        this.ctx.fillText(obj.name, x + width / 2, y + height / 2);
    }

    drawSelectionBox(obj, x, y, width, height) {
        this.ctx.strokeStyle = "#ff6b6b";
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([5, 5]);
        this.ctx.strokeRect(x - 2, y - 2, width + 4, height + 4);
        this.ctx.setLineDash([]);

        const handleSize = 6;
        this.ctx.fillStyle = "#ff6b6b";
        this.ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
        this.ctx.fillRect(x + width - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
        this.ctx.fillRect(x - handleSize / 2, y + height - handleSize / 2, handleSize, handleSize);
        this.ctx.fillRect(
            x + width - handleSize / 2,
            y + height - handleSize / 2,
            handleSize,
            handleSize
        );
    }

    onZoomChange(e) {
        this.zoom = parseInt(e.target.value);
        this.view.setZoomValue(this.zoom);
        this.redraw();
    }

    onClearCanvas(e) {
        if (confirm("¿Estás seguro de que deseas limpiar todo el lienzo?")) {
            this.model.clearCanvas();
            this.selectedObject = null;
            this.view.clearProperties();
            this.redraw();
        }
    }

    onDownload(e) {
        const link = document.createElement("a");
        link.href = this.canvas.toDataURL("image/png");
        link.download = "lienzo-moldes.png";
        link.click();
    }

    onDeleteMold(moldId) {
        if (this.onDeleteMoldCallback) {
            this.onDeleteMoldCallback(moldId).then(() => {
                this.loadMolds();
            });
        }
    }
}