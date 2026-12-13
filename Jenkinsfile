pipeline {
  agent any
  options {
    timeout(time: 25, unit: 'MINUTES')
  }
  environment {
    REGISTRY = 'rew6ks'
    TAG = "${env.BUILD_NUMBER}"
    VPS = 'root@144.31.253.6'
  }
  stages {
    stage('Build') {
      steps {
        sh 'docker build -t $REGISTRY/demo-api:$TAG api'
        sh 'docker build -t $REGISTRY/demo-web:$TAG web'
      }
    }
    stage('Test') {
      steps {
        // 1. модульные тесты api: сборка до стадии test падает, если упал хоть один тест
        sh 'docker build --target test api'
        // 2. манифесты Kubernetes собираются без ошибок
        sh 'kustomize build k8s > /dev/null'
        // 3. конфиг nginx синтаксически верен (host api подставляем заглушкой)
        sh 'docker run --rm --add-host api:127.0.0.1 $REGISTRY/demo-web:$TAG nginx -t'
      }
    }
    stage('Smoke') {
      steps {
        // запускаем собранный образ api и ждём, что он ответит на /healthz
        sh '''
          docker rm -f smoke-api >/dev/null 2>&1 || true
          docker run -d --name smoke-api $REGISTRY/demo-api:$TAG
          ok=0
          for i in $(seq 1 15); do
            if docker exec smoke-api wget -q -O- http://localhost:3000/healthz 2>/dev/null | grep -q ok; then
              ok=1
              break
            fi
            sleep 2
          done
          docker logs smoke-api --tail 20
          docker rm -f smoke-api >/dev/null
          [ "$ok" = 1 ]
        '''
      }
    }
    stage('Push') {
      steps {
        withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'U', passwordVariable: 'P')]) {
          sh 'echo "$P" | docker login -u "$U" --password-stdin'
          sh 'docker push $REGISTRY/demo-api:$TAG'
          sh 'docker push $REGISTRY/demo-web:$TAG'
        }
      }
    }
    stage('Deploy') {
      steps {
        sh '''
          cd k8s
          kustomize edit set image rew6ks/demo-api=rew6ks/demo-api:$TAG rew6ks/demo-web=rew6ks/demo-web:$TAG
          cd ..
          kustomize build k8s | ssh -o StrictHostKeyChecking=accept-new $VPS "kubectl apply -f -"
          ssh -o StrictHostKeyChecking=accept-new $VPS "kubectl rollout status deploy/api -n demo --timeout=300s && kubectl rollout status deploy/web -n demo --timeout=300s"
        '''
      }
    }
  }
  post {
    failure {
      sh '''
        ssh -o StrictHostKeyChecking=accept-new $VPS "
          kubectl get pods -n demo
          kubectl get events -n demo --sort-by=.lastTimestamp | tail -15
          kubectl logs -n demo -l app=api --tail=10 --prefix
          kubectl rollout undo deploy/api -n demo
          kubectl rollout undo deploy/web -n demo
        " || true
      '''
    }
  }
}