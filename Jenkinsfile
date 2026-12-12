pipeline {
  agent any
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
      sh 'ssh -o StrictHostKeyChecking=accept-new $VPS "kubectl rollout undo deploy/api -n demo; kubectl rollout undo deploy/web -n demo" || true'
    }
  }
}