'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const account = {
        type: Sequelize.INTEGER,
        primaryKey: true,
        allowNull: false,
        references: { model: 'Users', key: 'id' },
        onDelete: 'CASCADE'
      };
      await query.createTable('Follows', {
        followerId: account,
        followingId: account,
        createdAt: { type: Sequelize.DATE, allowNull: false }
      }, { transaction });
      await query.addIndex('Follows', ['followingId'], { transaction });
      await query.sequelize.query(
        'ALTER TABLE "Follows" ADD CONSTRAINT follows_distinct_users CHECK ("followerId" <> "followingId")',
        { transaction }
      );
    });
  },

  async down(query) {
    await query.dropTable('Follows');
  }
};
