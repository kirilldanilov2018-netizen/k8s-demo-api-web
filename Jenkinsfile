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
          ssh -o StrictHostKeyChecking=accept-new $VPS \
            "kubectl set image deploy/api api=$REGISTRY/demo-api:$TAG -n demo && \
             kubectl set image deploy/web web=$REGISTRY/demo-web:$TAG -n demo && \
             kubectl rollout status deploy/api -n demo --timeout=180s && \
             kubectl rollout status deploy/web -n demo --timeout=180s"
        '''
      }
    }
    post {
      failure {
        sh 'ssh -o StrictHostKeyChecking=accept-new $VPS "kubectl rollout undo deploy/api -n demo; kubectl rollout undo deploy/web -n demo" || true'
    }
  }
  }
}