FROM jenkins/jenkins:lts
USER root
RUN apt-get update && apt-get install -y docker.io openssh-client curl \
    && rm -rf /var/lib/apt/lists/*
ARG KUSTOMIZE_VERSION=5.4.3
RUN curl -fsSL "https://github.com/kubernetes-sigs/kustomize/releases/download/kustomize%2Fv${KUSTOMIZE_VERSION}/kustomize_v${KUSTOMIZE_VERSION}_linux_amd64.tar.gz" \
    | tar -xz -C /usr/local/bin kustomize