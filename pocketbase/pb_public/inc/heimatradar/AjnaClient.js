/** AjnaClient.js
 * 
 * Abstraction layer for pocketbase specific code.
 * enables easy integration into third-party applications, like games or mapping apps.
 */

class AjnaClient {

    // Event handlers
    onLogin         = null
    onLoginFailed   = null
    onLogout        = null
    onObjectCreated = null  // an object has been created / spawned
    onObjectDeleted = null  // an object has been deleted
    onObjectArrived = null  // an object entered our range
    onObjectLeft    = null  // on object left our range
    onObjectChanged = null  // the objects data has changed
    onObjectMoved   = null  // the objects position has changed

    /** working copy of the available geospatial objects.
     * Will be kept in sync with pocketbase eventually.
     * {
     *   record (pocketbase record),
     *   dirty (flag that indicates, that the object has been changed clint-side)
     *   data (custom client-side data, like leaflet markers or DOM ids)
     * }
     */
    objects = []
    _config = null
    _pb = null

    // player position
    _clientLat = null
    _clientLon = null
    _clientHeightFromGround = 0
    _clientHeightFromSealevel = 0

    /** Constuctor
     * 
     * @param config Configuration object,consisting of
     *      config.pocketbaseUri   (required) URI under which the requested pocketbase instance can be reached
     *      config.baseCollection  (required) pocketbase collection holding the full data
     *      config.liveView        (required) pocketbase view representing all the data we have full read access to. Necessary to perform live queries on all available objects
     *      config.authCollection  pocketbase collection, against which users authenticate
     */
    constructor(config) {
        this._config = config
        this._config.authCollection = config.authCollection || "users"
        this._pb = new PocketBase(config.pocketbaseUri)
    }

    /** callback
     * 
     * lets you call the defined handlers (like onLogin()) in a defined manner
     */
    _callback(handler, ...params) {
        if (handler) {
            handler(params)
        }
    }

    /** getOwnEntries
     * 
     *  returns a list of all entries in the pocketbase instance, that are owned by the user
     */
    getOwnEntries() {
        return this.pb.collection(this._config.base_collection).getFullList().then((e) => {
            return e
        })
    }

    /** isLoggedIn
     * 
     * checks if the user is authenticated
     */
    isLoggedIn() {
        return this._pb.authStore.isValid
    }


    /** logout
     * 
     * logs the user into the pocketbase instance
     */
    login(userId, userPass) {
        this._pb.collection(this._config.authCollection).authWithPassword(userId, userPass).then(function(e) {
            // successfully logged in
            this._callback(this.onLogin, e)
        }.bind(this)).catch(function(e) {
            // login failed
            this._callback(this.onLoginFailed, e)
        }.bind(this))
    }

    /** logout
     * 
     * logs the user out of the pocketbase instance
     */
    logout() {
        this._pb.authStore.clear()
        this._callback(this.onLogout)
    }

}