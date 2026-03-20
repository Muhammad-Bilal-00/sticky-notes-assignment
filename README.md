# Sticky Notes Board

A full-stack sticky notes web application containerized with Docker and deployed on Kubernetes.

## Project Overview

A draggable, color-coded sticky notes board. Users can create, edit, move, and delete notes. All data is stored persistently in a MySQL database via a Node.js REST API backend.

## Tools & Technologies

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript (served via Nginx) |
| Backend | Node.js, Express.js |
| Database | MySQL 8.0 |
| DB Admin | phpMyAdmin |
| Containerization | Docker, Docker Compose |
| Orchestration | Kubernetes (Minikube) |

## Application Architecture

```
Browser
   │
   ▼
[Frontend – Nginx :3000]
   │  proxies /api requests
   ▼
[Backend – Express :5000]
   │  SQL queries
   ▼
[MySQL :3306] ←── [phpMyAdmin :8080]
   │
[PersistentVolume – /var/lib/mysql]
```

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Health check |
| GET | /api/notes | Fetch all notes |
| POST | /api/notes | Create a note |
| PUT | /api/notes/:id | Update a note |
| DELETE | /api/notes/:id | Delete a note |

---

## Task 1 — Docker Build & Run

```bash
cd backend
docker build -t sticky-backend:latest .

cd ../frontend
docker build -t sticky-frontend:latest .

docker run -d --name mysql \
  -e MYSQL_ROOT_PASSWORD=rootpassword \
  -e MYSQL_DATABASE=stickynotes \
  -e MYSQL_USER=stickyuser \
  -e MYSQL_PASSWORD=stickypass \
  mysql:8.0

docker run -d --name sticky-backend \
  -p 5000:5000 \
  -e DB_HOST=mysql -e DB_USER=stickyuser \
  -e DB_PASSWORD=stickypass -e DB_NAME=stickynotes \
  --link mysql sticky-backend:latest

docker run -d --name sticky-frontend \
  -p 3000:80 --link sticky-backend:backend \
  sticky-frontend:latest

docker ps
```

---

## Task 2 — Docker Compose

```bash
docker-compose up --build -d
docker-compose ps
docker-compose logs -f
```

| Service | URL |
|---|---|
| Frontend | http://localhost:3000 |
| Backend API | http://localhost:5000/api/health |
| phpMyAdmin | http://localhost:8080 |

```bash
docker-compose down
```

---

## Task 3 — Kubernetes Deployment

```bash
minikube start --driver=docker
minikube image load sticky-frontend:latest
minikube image load sticky-backend:latest

kubectl apply -f k8s/mysql-secret.yaml
kubectl apply -f k8s/mysql-pv.yaml
kubectl apply -f k8s/mysql-pvc.yaml
kubectl apply -f k8s/mysql-deployment.yaml
kubectl apply -f k8s/backend-deployment.yaml
kubectl apply -f k8s/frontend-deployment.yaml
kubectl apply -f k8s/hpa.yaml

kubectl get pods
kubectl get services
kubectl get pv,pvc
kubectl get hpa

minikube service frontend
```

---

## Task 4 — Persistent Storage

MySQL data stored in PersistentVolume at `/var/lib/mysql`.

```bash
kubectl get pv mysql-pv
kubectl get pvc mysql-pvc
```

---

## Task 5 — HPA Scaling

| Setting | Value |
|---|---|
| Min Pods | 2 |
| Max Pods | 5 |
| CPU Target | 70% |

```bash
kubectl get hpa
kubectl describe hpa backend-hpa
```

---

## Project Structure

```
sticky-notes/
├── frontend/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── index.html
├── backend/
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── k8s/
│   ├── mysql-secret.yaml
│   ├── mysql-pv.yaml
│   ├── mysql-pvc.yaml
│   ├── mysql-deployment.yaml
│   ├── backend-deployment.yaml
│   ├── frontend-deployment.yaml
│   └── hpa.yaml
├── docker-compose.yml
├── .gitignore
└── README.md
```
