class FixedWindowCounter {
    constructor(maxRequests, windowDuration) {
        this.maxRequests = maxRequests;
        this.windowDuration = windowDuration;
        this.users = new Map();
    }

    allowRequest(userId){
        if(!this.users.has(userId)){
            this.users.set(userId,{
                count:1,
                windowStart : Date.now()
            });
            return true;
        }

        const currTime = Date.now();
        const user = this.users.get(userId);
        const lastWindowTime = user.windowStart;
        const timeElapsed =  currTime - lastWindowTime;

        if (timeElapsed >= this.windowDuration) {
            // Window expired
            user.count = 1;
            user.windowStart = currTime;
            return true;
        }else {
            if(user.count< this.maxRequests){
                user.count++;
                return true;
            }else{
                return false;
            }
        }
    }

}

const limiter = new FixedWindowCounter(3, 10000);

console.log(limiter.allowRequest("user1")); // 
console.log(limiter.allowRequest("user1")); // 
console.log(limiter.allowRequest("user1")); // 
console.log(limiter.allowRequest("user1")); // 
console.log(limiter.allowRequest("user2"));