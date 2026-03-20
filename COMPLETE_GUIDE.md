# 🗒️ STICKY NOTES — COMPLETE ASSIGNMENT GUIDE (FIXED)
### From Zero to Submission — Every Single Step Explained

---

## 🐛 BUGS THAT WERE FIXED (Read This First!)

Your original attempt failed because of **3 bugs** working together:

| # | Bug | Symptom | Fix |
|---|---|---|---|
| 1 | `server.js` only retried MySQL for **30 seconds** (10 × 3 s) | `❌ Could not connect to MySQL` | Increased to 30 retries × 5 s = **150 s** |
| 2 | `docker-compose.yml` had no MySQL **healthcheck** | Backend started before MySQL was ready | Added `healthcheck` + `condition: service_healthy` |
| 3 | Task 1 used `sleep 20` before starting backend | `curl: (7) Failed to connect to localhost port 5000` | Use Docker network + wait loop |

MySQL 8.0 takes **45–90 seconds** to fully initialize on first boot. Both bugs above meant the backend gave up before MySQL was ready, then called `process.exit(1)` — killing the container. That's why curl saw "Connection reset by peer" instead of a response.

---

## 📌 WHAT YOU ARE BUILDING

```
[Browser] → [Frontend: Nginx :3000] → [Backend: Node.js :5000] → [MySQL :3306]
```

- **Frontend** = Sticky Notes web UI (HTML/CSS/JS, served by Nginx)
- **Backend** = Node.js/Express REST API that saves/loads notes
- **Database** = MySQL 8.0 stores all notes permanently

---

## 📌 WHAT IS GOOGLE CLOUD SHELL?

Google Cloud Shell is a **free Linux computer** that runs in your browser.

**How to open it:**
1. Go to → https://console.cloud.google.com
2. Sign in with your Google account
3. Click the **>_** terminal icon at the top right
4. A black terminal opens at the bottom of the screen ✅

---

# ═══════════════════════════════════════════
# PHASE 0 — UPLOAD & SETUP
# ═══════════════════════════════════════════

## STEP 0.1 — Upload your ZIP file to Cloud Shell

1. Open Google Cloud Shell
2. Click the **three dots (⋮)** button at the top-right of the terminal
3. Click **"Upload"**
4. Select your `sticky-notes.zip` file
5. Wait for the success message

## STEP 0.2 — Confirm the file uploaded

```bash
ls ~
```

👀 You should see `sticky-notes.zip` in the list.

## STEP 0.3 — Unzip and enter the folder

```bash
cd ~
unzip sticky-notes.zip
cd sticky-notes
```

## STEP 0.4 — Verify all files are present

```bash
ls
ls frontend/
ls backend/
ls k8s/
```

👀 Expected output:
- Root: `backend/  frontend/  k8s/  docker-compose.yml  README.md  COMPLETE_GUIDE.md  .gitignore`
- `frontend/` → `index.html  Dockerfile  nginx.conf`
- `backend/` → `server.js  Dockerfile  package.json`
- `k8s/` → `mysql-secret.yaml  mysql-pv.yaml  mysql-pvc.yaml  mysql-deployment.yaml  backend-deployment.yaml  frontend-deployment.yaml  hpa.yaml`

## STEP 0.5 — Check Docker is working

```bash
docker --version
```

👀 You should see something like: `Docker version 24.x.x` ✅

## STEP 0.6 — Install Minikube (for Kubernetes later)

Do this now so it is ready when you need it.

```bash
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube
minikube version
```

👀 You should see: `minikube version: v1.x.x` ✅

---

# ═══════════════════════════════════════════
# TASK 1 — DOCKER CONTAINERIZATION (25%)
# ═══════════════════════════════════════════

> **What is Docker?**
> Docker packages your app into a portable box called a **container**.
> A **Dockerfile** is the recipe to build that box (called an **image**).

---

## STEP 1.1 — Build the backend Docker image

```bash
cd ~/sticky-notes/backend
docker build -t sticky-backend:latest .
```

> - `docker build` = tell Docker to build an image
> - `-t sticky-backend:latest` = name it `sticky-backend` with tag `latest`
> - `.` = use the Dockerfile in the current folder

⏳ Takes 1–2 minutes. You will see text scrolling — that is normal.

👀 At the end look for: `naming to docker.io/library/sticky-backend:latest`

## STEP 1.2 — Build the frontend Docker image

```bash
cd ~/sticky-notes/frontend
docker build -t sticky-frontend:latest .
```

⏳ This is faster (Nginx is small — about 30 seconds).

## STEP 1.3 — Confirm both images were created

```bash
docker images
```

👀 You should see TWO rows for your images:
```
REPOSITORY         TAG       IMAGE ID       CREATED
sticky-backend     latest    abc123...      Just now
sticky-frontend    latest    def456...      Just now
```

---

## STEP 1.4 — Create a shared Docker network

> ✅ FIX: Instead of the old deprecated `--link` flag, we use a proper Docker network.
> This lets containers find each other by name.

```bash
docker network create sticky-net
```

👀 You should see a long hex ID printed — that means the network was created. ✅

## STEP 1.5 — Run the MySQL database container

```bash
docker run -d \
  --name mysql \
  --network sticky-net \
  -e MYSQL_ROOT_PASSWORD=rootpassword \
  -e MYSQL_DATABASE=stickynotes \
  -e MYSQL_USER=stickyuser \
  -e MYSQL_PASSWORD=stickypass \
  mysql:8.0
```

> - `-d` = run in background (detached)
> - `--name mysql` = give this container the name "mysql"
> - `--network sticky-net` = join our shared network
> - `-e` = set environment variables

## STEP 1.6 — Wait for MySQL to fully start ⚠️ IMPORTANT

> ✅ FIX: MySQL 8.0 takes 45–90 seconds to fully initialize on first boot.
> The original guide said `sleep 20` which was NOT long enough.
> We use a proper wait loop that checks if MySQL is actually ready.

```bash
echo "⏳ Waiting for MySQL to be ready (this takes up to 90 seconds)..."
for i in $(seq 1 30); do
  if docker exec mysql mysqladmin ping -h localhost -u root -prootpassword --silent 2>/dev/null; then
    echo "✅ MySQL is ready!"
    break
  fi
  echo "   Attempt $i/30 — MySQL not ready yet, waiting 5 seconds..."
  sleep 5
done
```

> This loop checks every 5 seconds, up to 30 times (150 seconds total).
> When MySQL responds, it prints "✅ MySQL is ready!" and stops waiting.

## STEP 1.7 — Run the backend container

```bash
docker run -d \
  --name sticky-backend \
  --network sticky-net \
  -p 5000:5000 \
  -e DB_HOST=mysql \
  -e DB_USER=stickyuser \
  -e DB_PASSWORD=stickypass \
  -e DB_NAME=stickynotes \
  sticky-backend:latest
```

> - `-p 5000:5000` = map port 5000 of container to port 5000 on your machine
> - `--network sticky-net` = same network as MySQL so they can talk

## STEP 1.8 — Run the frontend container

```bash
docker run -d \
  --name sticky-frontend \
  --network sticky-net \
  -p 3000:80 \
  sticky-frontend:latest
```

> - `-p 3000:80` = access the website on port 3000

---

## STEP 1.9 — Verify all 3 containers are running

```bash
docker ps
```

👀 You should see THREE rows, all showing **Up**:
```
NAMES              STATUS
mysql              Up X seconds
sticky-backend     Up X seconds
sticky-frontend    Up X seconds
```

> If any container shows `Exited`, see the troubleshooting section at the bottom.

## 📸 SCREENSHOT 1 (Task 1)
> Run `docker ps` → take a full screenshot showing all 3 containers with **Up** status

---

## STEP 1.10 — Wait for backend to connect to MySQL, then test

> The backend may still be retrying MySQL for a few seconds after the container starts.
> Wait 15 seconds then test:

```bash
sleep 15
curl http://localhost:5000/api/health
```

👀 You should see:
```json
{"status":"OK","db":"MySQL connected"}
```

> ✅ If you see this, Task 1 is fully working!
>
> ❌ If you see an error, wait another 15 seconds and try again.
> The backend retries for up to 150 seconds.

## STEP 1.11 — Check logs if something is wrong

```bash
docker logs sticky-backend
```

👀 You should see lines like:
```
⏳  Waiting for MySQL... (29 retries left) — connect ECONNREFUSED
⏳  Waiting for MySQL... (28 retries left) — connect ECONNREFUSED
✅  MySQL connected & table ready
🚀  Backend running on port 5000
```

This is normal — it just means MySQL wasn't fully ready yet when the backend first tried.

---

## STEP 1.12 — Clean up Task 1 containers (before Task 2)

```bash
docker stop sticky-frontend sticky-backend mysql
docker rm   sticky-frontend sticky-backend mysql
docker network rm sticky-net
```

> **Why?** Docker Compose will create new containers with the same names.
> We must remove the old ones first to avoid name conflicts.

---

# ═══════════════════════════════════════════
# TASK 2 — DOCKER COMPOSE (20%)
# ═══════════════════════════════════════════

> **What is Docker Compose?**
> Instead of running 4 separate `docker run` commands,
> Docker Compose lets you define ALL services in ONE file (`docker-compose.yml`)
> and start everything with ONE command.
>
> ✅ FIX: Our `docker-compose.yml` now has a MySQL **healthcheck**.
> This makes the backend wait until MySQL is truly ready before starting —
> so you will never see the connection error again.

---

## STEP 2.1 — Go to the project root

```bash
cd ~/sticky-notes
```

## STEP 2.2 — Look at the docker-compose.yml file

```bash
cat docker-compose.yml
```

👀 You will see 4 services: `mysql`, `backend`, `frontend`, `phpmyadmin`.
Notice that `mysql` now has a `healthcheck` block, and `backend` has:
```yaml
depends_on:
  mysql:
    condition: service_healthy
```
This is what ensures the backend waits for MySQL to be ready.

## STEP 2.3 — Start all services with one command

```bash
cd ~/sticky-notes
docker compose up --build -d
```

> - `docker compose up` = start all services
> - `--build` = rebuild images from your Dockerfiles
> - `-d` = run in background

⏳ **This takes 3–5 minutes on first run.** Docker downloads MySQL and phpMyAdmin.
You will see a lot of text. This is normal. Wait for it to finish.

## STEP 2.4 — Check all services are running

```bash
docker compose ps
```

👀 You should see 4 services, all **running**:
```
NAME                  STATUS          PORTS
sticky-mysql          Up (healthy)    0.0.0.0:3306->3306/tcp
sticky-backend        Up              0.0.0.0:5000->5000/tcp
sticky-frontend       Up              0.0.0.0:3000->80/tcp
sticky-phpmyadmin     Up              0.0.0.0:8080->80/tcp
```

> ✅ `sticky-mysql` should say **Up (healthy)** — this confirms the healthcheck passed.

## STEP 2.5 — Test the backend API

```bash
curl http://localhost:5000/api/health
```

👀 Expected: `{"status":"OK","db":"MySQL connected"}`

## STEP 2.6 — Check backend logs to confirm connection

```bash
docker compose logs backend
```

👀 You should see:
```
✅  MySQL connected & table ready
🚀  Backend running on port 5000
```

## 📸 SCREENSHOT 2 (Task 2)
> Run `docker compose ps` → screenshot showing all 4 services as **Up**

---

## STEP 2.7 — Open the Sticky Notes app in browser

In Cloud Shell, click the **Web Preview** button (top-right of terminal, looks like a box with an arrow).
Click **"Preview on port 8080"** — then change the port number in the URL from `8080` to `3000`.

OR paste this command to get your preview URL directly:

```bash
echo "App URL: https://3000-dot-$(curl -s metadata.google.internal/computeMetadata/v1/instance/hostname -H 'Metadata-Flavor: Google').cloudshell.dev"
```

👀 Open that URL in your browser — you should see the Sticky Notes board!

## 📸 SCREENSHOT 3 (Task 2)
> Screenshot of the sticky notes app running in browser (colorful note board)

---

## STEP 2.8 — Open phpMyAdmin

Change port to **8080** in the Web Preview URL.

Login:
- **Server:** mysql
- **Username:** stickyuser
- **Password:** stickypass

Click `stickynotes` database → then `notes` table.

## 📸 SCREENSHOT 4 (Task 2)
> Screenshot of phpMyAdmin showing the `stickynotes` database

---

## STEP 2.9 — Stop Compose (keep images for Kubernetes)

```bash
docker compose down
```

> `down` stops and removes containers BUT **keeps the images**.
> We need those images for Kubernetes in Task 3.

---

# ═══════════════════════════════════════════
# TASK 3 — KUBERNETES DEPLOYMENT (30%)
# ═══════════════════════════════════════════

> **What is Kubernetes?**
> Docker runs containers on ONE machine.
> Kubernetes runs containers across MANY machines, auto-restarts crashed containers,
> and scales them up/down automatically.
> **Minikube** = a mini Kubernetes that runs on one machine for learning.

---

## STEP 3.1 — Start Minikube

```bash
minikube start --driver=docker
```

⏳ First time takes 3–5 minutes. Wait for it to finish.

## STEP 3.2 — Verify Minikube is running

```bash
minikube status
```

👀 You should see:
```
minikube: Running
cluster:  Running
kubectl:  Correctly Configured
```

## STEP 3.3 — Check kubectl is working

> `kubectl` = the command-line tool to control Kubernetes

```bash
kubectl version --client
kubectl get nodes
```

👀 `kubectl get nodes` should show one node with status **Ready**.

---

## STEP 3.4 — Load your Docker images into Minikube

> ⚠️ Minikube has its own separate Docker environment.
> You MUST copy your images into it — otherwise Kubernetes can't find them.

```bash
minikube image load sticky-backend:latest
```

⏳ Wait 30–60 seconds.

```bash
minikube image load sticky-frontend:latest
```

⏳ Wait again.

## STEP 3.5 — Confirm images loaded into Minikube

```bash
minikube image list | grep sticky
```

👀 You should see both:
```
docker.io/library/sticky-backend:latest
docker.io/library/sticky-frontend:latest
```

---

## STEP 3.6 — Go to project root and check YAML files

```bash
cd ~/sticky-notes
ls k8s/
```

👀 You should see these 7 files (ignore any mongo files — they are unused leftovers):
```
mysql-secret.yaml       ← database passwords
mysql-pv.yaml           ← Persistent Volume (Task 4)
mysql-pvc.yaml          ← Volume Claim (Task 4)
mysql-deployment.yaml   ← MySQL pod + service
backend-deployment.yaml ← 3 backend replicas
frontend-deployment.yaml← 3 frontend replicas
hpa.yaml                ← Autoscaling (Task 5)
```

---

## STEP 3.7 — Apply Kubernetes configs in ORDER

> ⚠️ Order matters! Apply the database first, then backend, then frontend.

**Step 3.7a — Apply the Secret (database passwords)**

```bash
kubectl apply -f k8s/mysql-secret.yaml
```

👀 Expected: `secret/mysql-secret created`

**Step 3.7b — Apply Persistent Volume (storage for MySQL data)**

```bash
kubectl apply -f k8s/mysql-pv.yaml
```

👀 Expected: `persistentvolume/mysql-pv created`

**Step 3.7c — Apply Persistent Volume Claim**

```bash
kubectl apply -f k8s/mysql-pvc.yaml
```

👀 Expected: `persistentvolumeclaim/mysql-pvc created`

**Step 3.7d — Deploy MySQL**

```bash
kubectl apply -f k8s/mysql-deployment.yaml
```

👀 Expected:
```
deployment.apps/mysql created
service/mysql created
```

## STEP 3.8 — Wait for MySQL pod to be fully ready ⚠️ IMPORTANT

> Do NOT apply backend until MySQL is **Running**. Keep checking:

```bash
kubectl get pods
```

Run this every 15 seconds until you see:
```
NAME                     READY   STATUS    RESTARTS   AGE
mysql-xxxxxxxxx-xxxxx    1/1     Running   0          Xs
```

> - STATUS must be **Running** (not `ContainerCreating` or `Pending`)
> - READY must be **1/1**

⏳ This typically takes 60–90 seconds on first run.

---

## STEP 3.9 — Deploy the Backend (3 replicas)

```bash
kubectl apply -f k8s/backend-deployment.yaml
```

👀 Expected:
```
deployment.apps/backend created
service/backend created
```

## STEP 3.10 — Deploy the Frontend (3 replicas)

```bash
kubectl apply -f k8s/frontend-deployment.yaml
```

👀 Expected:
```
deployment.apps/frontend created
service/frontend created
```

---

## STEP 3.11 — Wait for all pods to be Running

```bash
kubectl get pods
```

⏳ Wait 1–2 minutes, keep running the command. You should eventually see **7 pods total**:

```
NAME                        READY   STATUS    RESTARTS   AGE
mysql-xxxxxxx-xxxxx         1/1     Running   0          2m
backend-xxxxxxx-xxxxx       1/1     Running   0          1m
backend-xxxxxxx-xxxxx       1/1     Running   0          1m
backend-xxxxxxx-xxxxx       1/1     Running   0          1m
frontend-xxxxxxx-xxxxx      1/1     Running   0          30s
frontend-xxxxxxx-xxxxx      1/1     Running   0          30s
frontend-xxxxxxx-xxxxx      1/1     Running   0          30s
```

> 1 mysql + 3 backend + 3 frontend = **7 pods total**

## 📸 SCREENSHOT 5 (Task 3)
> Run `kubectl get pods` → screenshot showing **all 7 pods** with STATUS = **Running**

---

## STEP 3.12 — Check services

```bash
kubectl get services
```

👀 Expected:
```
NAME         TYPE        CLUSTER-IP      EXTERNAL-IP   PORT(S)          AGE
kubernetes   ClusterIP   10.96.0.1       <none>        443/TCP          5m
frontend     NodePort    10.x.x.x        <none>        80:30000/TCP     1m
backend      ClusterIP   10.x.x.x        <none>        5000/TCP         2m
mysql        ClusterIP   None            <none>        3306/TCP         3m
```

## 📸 SCREENSHOT 6 (Task 3)
> Run `kubectl get services` → screenshot

---

## STEP 3.13 — Open the app via Minikube

```bash
minikube service frontend --url
```

👀 You will get a URL like: `http://192.168.49.2:30000`

Copy that URL and open it in your browser.

> ⚠️ Note: In Cloud Shell, this IP may not be directly reachable in your browser.
> Use this alternative instead:

```bash
kubectl port-forward service/frontend 8888:80 &
```

Then use Cloud Shell Web Preview on port **8888**.

## 📸 SCREENSHOT 7 (Task 3)
> Screenshot of the sticky notes app working in browser via Kubernetes

---

# ═══════════════════════════════════════════
# TASK 4 — PERSISTENT STORAGE (part of 15%)
# ═══════════════════════════════════════════

> You already applied PV and PVC in Steps 3.7b and 3.7c.
> MySQL data is stored at `/var/lib/mysql` inside the PersistentVolume.
> Now just verify.

## STEP 4.1 — Check Persistent Volume and Claim

```bash
kubectl get pv
```

👀 Expected:
```
NAME       CAPACITY   ACCESS MODES   RECLAIM POLICY   STATUS   CLAIM               STORAGECLASS
mysql-pv   1Gi        RWO            Retain           Bound    default/mysql-pvc   manual
```

```bash
kubectl get pvc
```

👀 Expected:
```
NAME        STATUS   VOLUME     CAPACITY   ACCESS MODES   STORAGECLASS
mysql-pvc   Bound    mysql-pv   1Gi        RWO            manual
```

> **STATUS must say Bound** — this means the storage is connected to MySQL ✅

```bash
kubectl get pv,pvc
```

## 📸 SCREENSHOT 8 (Task 4)
> Run `kubectl get pv,pvc` → screenshot showing both with STATUS = **Bound**

---

# ═══════════════════════════════════════════
# TASK 5 — AUTOSCALING (part of 15%)
# ═══════════════════════════════════════════

> **What is HPA (Horizontal Pod Autoscaler)?**
> If your app gets too much traffic (CPU > 70%),
> Kubernetes automatically adds more pods (up to 5).
> When traffic drops, it removes pods (minimum 2 always running).

---

## STEP 5.1 — Enable metrics server

> HPA needs to measure CPU usage. Enable the metrics addon:

```bash
minikube addons enable metrics-server
```

👀 Expected: `metrics-server was successfully enabled` ✅

## STEP 5.2 — Apply HPA

```bash
kubectl apply -f k8s/hpa.yaml
```

👀 Expected:
```
horizontalpodautoscaler.autoscaling/backend-hpa created
horizontalpodautoscaler.autoscaling/frontend-hpa created
```

## STEP 5.3 — Check HPA status

```bash
kubectl get hpa
```

👀 Expected:
```
NAME           REFERENCE             TARGETS         MINPODS   MAXPODS   REPLICAS   AGE
backend-hpa    Deployment/backend    <unknown>/70%   2         5         3          30s
frontend-hpa   Deployment/frontend   <unknown>/70%   2         5         3          30s
```

> `<unknown>` for CPU is completely normal at first — metrics take 1–2 minutes to start collecting.

## STEP 5.4 — Get more detail (good for documentation)

```bash
kubectl describe hpa backend-hpa
```

## 📸 SCREENSHOT 9 (Task 5)
> Run `kubectl get hpa` → screenshot showing MINPODS=2, MAXPODS=5

---

# ═══════════════════════════════════════════
# TASK 6 — DOCUMENTATION & README
# ═══════════════════════════════════════════

Your `README.md` is inside the project folder. View it:

```bash
cat ~/sticky-notes/README.md
```

## STEP 6.1 — Add screenshots folder and upload your screenshots

```bash
mkdir -p ~/sticky-notes/screenshots
```

Upload your screenshots using Cloud Shell's upload button, naming them:
```
1-docker-ps.png
2-compose-ps.png
3-app-browser.png
4-phpmyadmin.png
5-kubectl-pods.png
6-kubectl-services.png
7-app-kubernetes.png
8-pv-pvc.png
9-hpa.png
```

---

# ═══════════════════════════════════════════
# PHASE 7 — GIT & GITHUB SUBMISSION
# ═══════════════════════════════════════════

## STEP 7.1 — Create a GitHub account (if you don't have one)

Go to → https://github.com → Sign Up (free)

## STEP 7.2 — Create a new repository on GitHub

1. After login, click the **+** button (top right) → **"New repository"**
2. Name: `sticky-notes-assignment`
3. Set to **Public**
4. Do NOT tick "Add README" (you already have one)
5. Click **"Create repository"**

## STEP 7.3 — Configure Git in Cloud Shell

```bash
git config --global user.name "Your Full Name"
git config --global user.email "your.email@gmail.com"
```

## STEP 7.4 — Initialize and push

```bash
cd ~/sticky-notes
git init
git add .
git commit -m "Assignment 2: Sticky Notes - Docker and Kubernetes"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/sticky-notes-assignment.git
git push -u origin main
```

> ⚠️ Replace `YOUR_USERNAME` with your actual GitHub username!

> ⚠️ **GitHub no longer accepts your regular password for git push.**
> You need a **Personal Access Token**:
> 1. GitHub → Profile Picture → Settings → Developer settings
> 2. Personal access tokens → Tokens (classic) → Generate new token
> 3. Set expiry to 90 days, tick **"repo"** checkbox
> 4. Click Generate → **COPY THE TOKEN** (you won't see it again!)
> 5. When Git asks for password → paste the token

## STEP 7.5 — Verify it uploaded

Go to: `https://github.com/YOUR_USERNAME/sticky-notes-assignment`

👀 You should see all your files on GitHub ✅

---

# ═══════════════════════════════════════════
# 📸 COMPLETE SCREENSHOTS CHECKLIST
# ═══════════════════════════════════════════

| # | Command to Run | What It Proves | Task |
|---|---|---|---|
| 1 | `docker ps` | 3 containers running | Task 1 |
| 2 | `docker compose ps` | 4 services running | Task 2 |
| 3 | Web Preview port 3000 | App working in browser | Task 2 |
| 4 | Web Preview port 8080 | phpMyAdmin + MySQL | Task 2 |
| 5 | `kubectl get pods` | All 7 pods Running | Task 3 |
| 6 | `kubectl get services` | All services listed | Task 3 |
| 7 | App via Minikube URL | App working on K8s | Task 3 |
| 8 | `kubectl get pv,pvc` | Status = Bound | Task 4 |
| 9 | `kubectl get hpa` | Min=2, Max=5, CPU=70% | Task 5 |

---

# ═══════════════════════════════════════════
# 📁 FINAL GIT REPO STRUCTURE
# ═══════════════════════════════════════════

```
sticky-notes-assignment/
│
├── frontend/
│   ├── index.html          ← The sticky notes web page
│   ├── nginx.conf          ← Nginx reverse proxy config
│   └── Dockerfile          ← How to build frontend image
│
├── backend/
│   ├── server.js           ← Node.js Express API
│   ├── package.json        ← Node.js dependencies
│   └── Dockerfile          ← How to build backend image
│
├── k8s/
│   ├── mysql-secret.yaml           ← DB passwords (Task 3)
│   ├── mysql-pv.yaml               ← Persistent Volume (Task 4)
│   ├── mysql-pvc.yaml              ← Volume Claim (Task 4)
│   ├── mysql-deployment.yaml       ← MySQL pod + headless service
│   ├── backend-deployment.yaml     ← 3 backend replicas + ClusterIP
│   ├── frontend-deployment.yaml    ← 3 frontend replicas + NodePort
│   └── hpa.yaml                    ← Autoscaling min=2 max=5 (Task 5)
│
├── screenshots/
│   ├── 1-docker-ps.png
│   ├── 2-compose-ps.png
│   ├── 3-app-browser.png
│   ├── 4-phpmyadmin.png
│   ├── 5-kubectl-pods.png
│   ├── 6-kubectl-services.png
│   ├── 7-app-kubernetes.png
│   ├── 8-pv-pvc.png
│   └── 9-hpa.png
│
├── docker-compose.yml      ← Task 2 (with MySQL healthcheck)
├── COMPLETE_GUIDE.md       ← This guide
├── README.md               ← Task 6 documentation
└── .gitignore
```

---

# ═══════════════════════════════════════════
# ⚠️ TROUBLESHOOTING
# ═══════════════════════════════════════════

**Problem: `curl: (7) Failed to connect to localhost port 5000`**
```bash
# Backend container has exited. Check why:
docker logs sticky-backend
# If you see "Could not connect to MySQL", MySQL wasn't ready.
# Solution: make sure you waited for MySQL (Step 1.6) before running backend.
# Restart: docker rm sticky-backend then re-run Step 1.7
```

**Problem: `curl: (56) Recv failure: Connection reset by peer`**
```bash
# The backend process exited (it called process.exit(1) after failing MySQL retries).
# The container is running but nothing is listening on port 5000.
docker logs sticky-backend   # confirm you see "Could not connect to MySQL"
docker restart sticky-backend
sleep 30
curl http://localhost:5000/api/health
```

**Problem: Container shows `Exited` in docker ps**
```bash
docker logs <container-name>   # read the error message
```

**Problem: `docker compose` shows backend as `Exiting` then restarting**
```bash
docker compose logs mysql      # is MySQL healthy?
docker compose logs backend    # what error does backend show?
# If MySQL healthcheck passes but backend still fails, wait longer
```

**Problem: Minikube won't start**
```bash
minikube delete
minikube start --driver=docker
```

**Problem: Pods stuck in `Pending` state**
```bash
kubectl describe pod <pod-name>
# Look at the "Events:" section at the bottom for the reason
```

**Problem: Backend pods stuck in `CrashLoopBackOff`**
```bash
kubectl logs <backend-pod-name>
# If you see MySQL connection errors, MySQL pod may not be ready yet
kubectl get pods   # confirm mysql pod is 1/1 Running first
kubectl rollout restart deployment/backend
```

**Problem: Images not found in Minikube (`ErrImageNeverPull`)**
```bash
# Make sure you ran both:
minikube image load sticky-backend:latest
minikube image load sticky-frontend:latest
# Confirm they loaded:
minikube image list | grep sticky
# Then restart the deployments:
kubectl rollout restart deployment/backend
kubectl rollout restart deployment/frontend
```

**Problem: `git push` asks for password and fails**
```bash
# Use a Personal Access Token, not your GitHub password.
# See Step 7.4 above for how to generate one.
```

---

# ═══════════════════════════════════════════
# ✅ FINAL CHECKLIST BEFORE SUBMISSION
# ═══════════════════════════════════════════

- [ ] Task 1: `docker ps` shows 3 containers with **Up** status ✅
- [ ] Task 1: `curl http://localhost:5000/api/health` returns `{"status":"OK"}` ✅
- [ ] Task 2: `docker compose ps` shows 4 services ✅
- [ ] Task 2: `sticky-mysql` shows **Up (healthy)** ✅
- [ ] Task 2: App visible in browser on port 3000 ✅
- [ ] Task 2: phpMyAdmin accessible on port 8080 ✅
- [ ] Task 3: `kubectl get pods` shows **7 pods** all Running ✅
- [ ] Task 3: `kubectl get services` shows frontend, backend, mysql ✅
- [ ] Task 3: App works via Minikube/port-forward URL ✅
- [ ] Task 4: `kubectl get pv,pvc` shows both **Bound** ✅
- [ ] Task 5: `kubectl get hpa` shows min=2, max=5, CPU=70% ✅
- [ ] Task 6: README.md exists with all sections ✅
- [ ] screenshots/ folder has all 9 screenshots ✅
- [ ] GitHub repo is **Public** ✅
- [ ] All files pushed to GitHub ✅
- [ ] GitHub repo link submitted ✅
