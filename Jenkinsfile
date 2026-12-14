pipeline {
    agent any
    stages {
        stage('Console') {
            steps { dir('frontend') { sh 'npm ci && npm run build && npm audit --audit-level=high' } }
        }
        stage('Services') {
            steps { sh 'mvn -B -ntp verify' }
        }
    }
    post { always { junit allowEmptyResults: true, testResults: '**/target/surefire-reports/*.xml' } }
}
